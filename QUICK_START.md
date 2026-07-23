# Plenary AI - Phase 2 Quick Start Guide

## 🚀 Start the Server

```bash
cd c:\Users\Acer\plenary-ai-clean
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --reload
```

Server runs at: **http://localhost:8000**

---

## 📚 API Documentation

**Swagger UI:** http://localhost:8000/docs

---

## ✅ Quick Test

### 1. Register User
```bash
POST http://localhost:8000/register
Content-Type: application/json

{
  "full_name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

### 2. Login
```bash
POST http://localhost:8000/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGci...",
  "token_type": "bearer"
}
```

### 3. Use Token in Swagger
1. Go to http://localhost:8000/docs
2. Click "Authorize" button (top right)
3. Enter: `Bearer <your-access-token>`
4. Click "Authorize"
5. Try endpoints with 🔒 lock icon

### 4. Create Meeting
```bash
POST http://localhost:8000/meetings
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Team Standup",
  "description": "Daily standup meeting"
}
```

### 5. Upload File
```bash
POST http://localhost:8000/meetings/1/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: <select your .mp3/.wav/.mp4/.m4a/.pdf file>
```

### 6. List Meetings
```bash
GET http://localhost:8000/meetings?skip=0&limit=10
Authorization: Bearer <token>
```

### 7. Get Meeting Details
```bash
GET http://localhost:8000/meetings/1
Authorization: Bearer <token>
```

### 8. Download File
```bash
GET http://localhost:8000/meetings/1/download
Authorization: Bearer <token>
```

**Response:**
```json
{
  "download_url": "https://...",
  "expires_in": 3600
}
```

### 9. Delete Meeting
```bash
DELETE http://localhost:8000/meetings/1
Authorization: Bearer <token>
```

---

## 🔧 Environment Setup

**Required `.env` variables:**

```env
DATABASE_URL=postgresql://user:pass@host:port/db
SECRET_KEY=your-secret-key-min-32-chars
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=meeting-files
```

---

## 📁 Supported File Types

✅ **Audio:** mp3, wav, m4a  
✅ **Video:** mp4, mov  
✅ **Documents:** pdf

**Max Size:** 500MB (configurable)

---

## 🧪 Run Automated Tests

```bash
python test_api_workflow.py
```

---

## 📖 Full Documentation

See `PHASE2_COMPLETION_SUMMARY.md` for complete details.

---

## ⚠️ Troubleshooting

**401 Unauthorized:**
- Check token in Authorization header
- Format: `Authorization: Bearer <token>`

**502 File upload failed:**
- Verify Supabase credentials in `.env`
- Check bucket exists in Supabase

**413 File too large:**
- Increase `MAX_UPLOAD_SIZE_MB` in `.env`

---

## 🎯 All Endpoints

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/register` | POST | ❌ | Register user |
| `/login` | POST | ❌ | Login |
| `/me` | GET | ✅ | Current user |
| `/meetings` | POST | ✅ | Create meeting |
| `/meetings` | GET | ✅ | List meetings |
| `/meetings/{id}` | GET | ✅ | Get details |
| `/meetings/{id}` | PUT | ✅ | Update |
| `/meetings/{id}` | DELETE | ✅ | Delete |
| `/meetings/{id}/upload` | POST | ✅ | Upload file |
| `/meetings/{id}/download` | GET | ✅ | Get download URL |

---

**Status:** ✅ Phase 2 Complete - Ready for Production
