/**
 * API xatosi. Xato middleware'i (src/middleware/error.ts) uni aynan UI tushunadigan shaklga o'giradi:
 *   { "error": "<o'zbekcha xabar>", "details"?: [{ "field": "...", "message": "..." }] }
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Mock'dagi `fail()` bilan bir xil: xato tashlaydi (hech qachon qaytmaydi) */
export function fail(status: number, message: string): never {
  throw new ApiError(status, message);
}
