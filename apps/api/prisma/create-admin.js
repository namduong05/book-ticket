import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { registerSchema } from '../src/modules/auth/auth.schemas.js';

const input = registerSchema.safeParse({
  email: process.env.ADMIN_EMAIL,
  name: process.env.ADMIN_NAME,
  password: process.env.ADMIN_PASSWORD,
});

if (!input.success) {
  console.error('Cần đặt ADMIN_EMAIL, ADMIN_NAME và ADMIN_PASSWORD (8–128 ký tự).');
  process.exitCode = 1;
} else {
  const prisma = new PrismaClient();
  const { email, name, password } = input.data;
  try {
    const passwordHash = await argon2.hash(password);
    await prisma.user.create({ data: { email: email.toLowerCase(), name, passwordHash, role: 'ADMIN' } });
    console.log('Đã tạo tài khoản quản trị.');
  } catch (error) {
    console.error(error.code === 'P2002'
      ? 'Email đã tồn tại. Hãy chọn email mới dành cho tài khoản quản trị.'
      : 'Không thể tạo admin. Kiểm tra kết nối và migration PostgreSQL.');
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
