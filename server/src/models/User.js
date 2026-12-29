import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;
export const ROLES = ['student', 'teacher', 'principal', 'parent'];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, index: true },
    phone: String,
    active: { type: Boolean, default: true },

    // Students only
    batch: { type: Schema.Types.ObjectId, ref: 'Batch', index: true },
    rollNumber: String,
    // Students only: a parent's name/phone kept on file when they don't have a login (yet)
    parentContact: { name: String, phone: String },

    // Teachers only: subjects they are qualified to teach (used when building the routine)
    subjects: [{ type: Schema.Types.ObjectId, ref: 'Subject' }],

    // Parents only: the students this parent may view
    children: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

userSchema.statics.hashPassword = (plain) => bcrypt.hash(plain, 10);
userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

export const User = model('User', userSchema);
