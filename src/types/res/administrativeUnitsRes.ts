// Viết tay theo record C# của backend vì swagger chỉ khai "200 OK": Modules/AdministrativeUnits/AdministrativeUnitQueries.cs của
// backend `main` (7c79fa8), cùng bản với image smartsolar-api build 21/10/2026

/** Tỉnh, thành phố đang hiệu lực (GET /api/administrative-units/provinces). `unitType`: PROVINCE | MUNICIPALITY */
export type ProvinceView = {
  /** 2 chữ số, giữ số 0 ở đầu */
  code: string
  name: string
  unitType: string
}

/** Một phường, xã hoặc đặc khu đang hiệu lực (GET /api/administrative-units/communes) */
export type Commune = {
  /** 5 chữ số, giữ số 0 ở đầu */
  code: string
  name: string
  /** WARD | COMMUNE | SPECIAL_ZONE */
  unitType: string
  provinceCode: string
}
