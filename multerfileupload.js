import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const PORT = 3000;

// Needed if using ES modules - to get exact path of file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads directory exists (safe to run every time)
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// In-memory "database"
const uploads = []; //each item: { id, originalName, filename, size, mimetype, url, uploadedAt }

// Configure Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safeBase=path.parse(file.originalname).name.replace(/[^\w\-]+/g, '_');
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `${safeBase}-${unique}${ext}`);
  }
});
// Basic validation - File TYPE
const allowed = new Set([
  'image/png', 'image/jpeg', 'image/gif',
  'application/pdf',
  'text/plain'
]);

function fileFilter(req, file, cb) {
  if (allowed.has(file.mimetype)) cb(null, true);
  else cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE','Unsupported file type'));
}

// 5 MB limit (adjust as you like)
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

// Serve uploaded files statically (so we can click links)
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.json());
// Multer/size/type errors -> friendly message to know error 
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large (max 5MB).' });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Unsupported file type or too many files.' });
    }
  }
  next(err);
});
// Fallback error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});


// Get file upload page  
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "fileupload.html"));
});

// Single file: field name = "file"
app.post('/upload', upload.single('file'), (req, res) => {
  const f = req.file;
  const item = {
    id: f.filename,                 // simple id
    originalName: f.originalname,
    filename: f.filename,
    size: f.size,
    mimetype: f.mimetype,
    url: `/uploads/${f.filename}`,
    uploadedAt: new Date().toISOString()
  };
  uploads.push(item);
  console.log('uploaded');
  
  res.status(201).json({ message: 'Uploaded!', file: item });
});

// List uploads (from memory)
app.get('/files', (req, res) => {
  res.json(uploads);
});

// ----------------------------------------------------------------------

// Multiple files: field name = "files"
app.post('/uploads', upload.array('files', 10), (req, res) => {
  const added = req.files.map(f => {
    const item = {
      id: f.filename,
      originalName: f.originalname,
      filename: f.filename,
      size: f.size,
      mimetype: f.mimetype,
      url: `/uploads/${f.filename}`,
      uploadedAt: new Date().toISOString()
    };
    uploads.push(item);
    return item;
  });
  res.status(201).json({ message: 'Uploaded!', files: added });
});

// Optional: download endpoint
app.get('/download/:name', (req, res) => {
  const safeName = path.basename(req.params.name); // prevent path traversal
  const filePath = path.join(UPLOAD_DIR, safeName);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Not found' });
  res.download(filePath);
});

// Gallery page: show all uploaded images
app.get("/gallery", (req, res) => {
  // Filter uploads array for images only
  const images = uploads.filter(f => f.mimetype.startsWith("image/"));

  // Build HTML dynamically
  const html = `
    <h2>Uploaded Images</h2>
    <div style="display:flex; flex-wrap:wrap; gap:10px;">
      ${images.map(img => `
        <div style="border:1px solid #ccc; padding:5px; text-align:center;">
          <img src="${img.url}" alt="${img.originalName}" style="max-width:200px; display:block;"/>
          <p>${img.originalName}</p>
        </div>
      `).join("")}
    </div>
    <p><a href="/">⬅ Back to upload</a></p>
  `;

  res.send(html);
});

// -------------------------------------------------------------------------

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));