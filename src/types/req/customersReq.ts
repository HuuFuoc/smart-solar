/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

/** Khách hàng cá nhân (B2C, backend 9b9a1c5): bỏ customerType, companyName, taxCode */
export type CreateCustomerProfileRequest = {
  note?: string | null
}

export type CreatePropertySiteRequest = {
  name?: string | null
  province?: string | null
  district?: string | null
  ward?: string | null
  streetLine?: string | null
  /** Format: double */
  latitude?: number | null
  /** Format: double */
  longitude?: number | null
  installationSurfaceType?: InstallationSurfaceType
  surfaceMaterial?: string | null
  note?: string | null
  provinceCode?: string | null
  communeCode?: string | null
}

export type InstallationSurfaceType = 'ROOFTOP' | 'GROUND' | 'CARPORT' | 'FACADE' | 'OTHER'
