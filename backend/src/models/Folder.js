import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const folderEntrySchema = new mongoose.Schema(
  {
    label: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    adminEmail: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    passwordsEncrypted: {
      type: [String],
      default: [],
    },
    // Legacy single-password field kept optional for backward compatibility
    passwordEncrypted: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  { timestamps: true }
);

const folderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    folderPasswordHash: {
      type: String,
      required: true,
      select: false,
    },
    entries: {
      type: [folderEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

folderSchema.methods.verifyFolderPassword = function verifyFolderPassword(plainPassword) {
  return bcrypt.compare(String(plainPassword ?? ''), this.folderPasswordHash);
};

folderSchema.statics.hashFolderPassword = function hashFolderPassword(plainPassword) {
  return bcrypt.hash(String(plainPassword ?? ''), 12);
};

export const Folder = mongoose.model('Folder', folderSchema);
