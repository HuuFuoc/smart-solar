/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type SupplementRequest = {
  /** Format: int32 */
  expectedRevision?: number
  supplement?: unknown
}
