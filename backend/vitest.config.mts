import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["./test/global-setup.ts"],
    // Barcha fayllar bitta haqiqiy PostgreSQL'ni bo'lishadi -> ketma-ket ishlaydi
    fileParallelism: false,
    pool: "forks",
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-test-secret-test-secret-0123456789",
      BCRYPT_ROUNDS: "4",
      CORS_ORIGIN: "http://localhost:5173,https://app.example.com",
      APP_TIMEZONE: "Asia/Tashkent",
      SEED_DEMO: "",
      ADMIN_PHONE: "",
      ADMIN_PASSWORD: "",
    },
  },
});
