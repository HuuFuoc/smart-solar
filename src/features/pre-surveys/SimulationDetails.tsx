import type { ReactNode } from 'react'
import { KeyValueList, type KV } from '@/components/common/ui/lists'
import { Facts } from '@/features/pre-surveys/Facts'
import { RainfallChart } from '@/features/pre-surveys/RainfallChart'
import { formatCoordinates, mapsUrl } from '@/features/pre-surveys/preSurveyDisplay'
import {
  CLIMATE_DISCLAIMER,
  MONTH_NAMES,
  REGIONAL_CLIMATE_DISCLAIMER,
  assumptionText,
  climateDegraded,
  climateMissingText,
  formatFixed1,
  formatKwh,
  formatMm,
  formatOne,
  installationSourceLabel,
  isRegionalClimate,
  limitationText,
  regionalCoverageText,
} from '@/features/pre-surveys/simulationDisplay'
import { hasRainfall, rainfallBars } from '@/features/pre-surveys/simulationOutcome'
import type { ClimateContext, InstallationValue, RegionalEstimate, SimulationDetail } from '@/types/res/simulationsRes'

// Ba mục gập ở cuối kết quả mô phỏng, cho người cần xem chi tiết:
// khoảng cách lắp đặt đã dùng, khí hậu (tại địa điểm hoặc trung bình khu vực), giả định và giới hạn của mô phỏng.
// Toạ độ trong đây luôn là toạ độ công trình; tâm khu vực của backend chỉ để minh hoạ nên không hiện.

type Location = { latitude: number; longitude: number }

/** Mục gập lại, bấm tiêu đề để mở */
function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-t border-line pt-3">
      <summary className="tap w-fit cursor-pointer text-body font-medium text-accent-fg underline-offset-4 hover:underline">
        {title}
      </summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  )
}

export function SimulationDetails({ detail, location }: { detail: SimulationDetail; location: Location | null }) {
  return (
    <div className="space-y-3">
      <InstallationDetails detail={detail} />
      <ClimateDetails detail={detail} location={location} />
      <AssumptionDetails detail={detail} />
    </div>
  )
}

/** Tài liệu ghi nguồn của một khoảng cách, ví dụ ", Datasheet X, mục 4.2" */
function documentText(value: InstallationValue) {
  if (!value.documentRef) return ''
  if (!value.documentSection) return `, ${value.documentRef}`
  return `, ${value.documentRef}, mục ${value.documentSection}`
}

/** Một dòng khoảng cách: giá trị (mm) và nguồn của giá trị đó */
function installationRow(label: string, value: InstallationValue): KV {
  return {
    k: label,
    v: (
      <>
        <span className="tnum">{formatMm(value.valueMm)}</span>
        <span className="block text-meta font-normal text-fg-3">
          {installationSourceLabel(value)}
          {value.documentedMinimumMm != null && `, tối thiểu ${formatMm(value.documentedMinimumMm)}`}
          {documentText(value)}
        </span>
      </>
    ),
  }
}

function InstallationDetails({ detail }: { detail: SimulationDetail }) {
  const { installation, mounting } = detail
  const rows = [
    installationRow('Khe giữa hai tấm', installation.panelGapMm),
    installationRow('Khoảng cách giữa hai hàng', installation.rowGapMm),
    installationRow('Lùi vào từ mép mái', installation.edgeSetbackMm),
    installationRow('Cách vật cản', installation.obstacleClearanceMm),
  ]
  if (mounting.type === 'RACK') {
    rows.push(installationRow('Mép thấp khung cách mái', installation.rackLowEdgeClearanceMm))
  }
  rows.push(installationRow('Độ dày tấm', installation.moduleThicknessMm))

  return (
    <More title="Khoảng cách lắp đặt đã dùng">
      <KeyValueList items={rows} />
      {installation.shadeEstimateRowGapMm != null && (
        <p className="text-meta text-fg-3">
          Khoảng cách hàng ước tính để không che nhau: {formatMm(installation.shadeEstimateRowGapMm)} (ngày hạ chí và
          đông chí, 9 giờ đến 15 giờ).
        </p>
      )}
    </More>
  )
}

function ClimateDetails({ detail, location }: { detail: SimulationDetail; location: Location | null }) {
  const { climate } = detail
  const climateContext = climate.status === 'SUCCEEDED' ? climate.context : null
  const regional = climate.regional ?? null
  // Kết quả theo vùng vẫn là khí hậu khu vực khi NASA POWER lỗi (khối regional null): không đổi sang "tại địa điểm"
  const regionalBasis = isRegionalClimate(climate, detail.estimateBasis)
  const hasLocation = detail.surface.latitude != null && detail.surface.longitude != null
  return (
    <More title={regionalBasis ? 'Khí hậu khu vực TP.HCM' : 'Khí hậu tại địa điểm'}>
      {location && (
        <p className="text-body text-fg-2">
          {regionalBasis ? 'Toạ độ công trình' : 'Tại toạ độ'}{' '}
          <span className="tnum font-medium text-fg">{formatCoordinates(location.latitude, location.longitude)}</span>
          {regionalBasis ? '; số liệu khí hậu là trung bình cả khu vực, không riêng điểm này. ' : ' của địa điểm. '}
          <a
            className="tap ui-link font-medium"
            href={mapsUrl(location.latitude, location.longitude)}
            target="_blank"
            rel="noreferrer"
          >
            Xem trên bản đồ
            <span className="sr-only"> (mở tab mới)</span>
          </a>
        </p>
      )}
      {climateContext ? (
        <ClimateNumbers context={climateContext} regional={regional} degraded={climateDegraded(climate)} />
      ) : (
        <p className="text-body text-fg-2">{climateMissingText(climate, hasLocation, detail.estimateBasis)}</p>
      )}
    </More>
  )
}

function ClimateNumbers({
  context,
  regional,
  degraded,
}: {
  context: ClimateContext
  regional: RegionalEstimate | null
  /** Khí hậu khu vực chỉ dựa trên một phần điểm mẫu */
  degraded: boolean
}) {
  const { metadata } = context
  const rainfall = rainfallBars(context.monthly)
  return (
    <>
      <Facts
        items={[
          { k: 'Bức xạ cả năm', v: `${formatKwh(context.annualIrradiationKwhPerM2)} kWh/m²` },
          { k: 'Nhiệt độ trung bình', v: `${formatOne(context.annualMeanTemperatureC)} °C` },
          { k: 'Lượng mưa cả năm', v: `${formatKwh(context.annualPrecipitationMm)} mm` },
        ]}
      />
      {hasRainfall(rainfall) && <RainfallChart bars={rainfall} />}
      <div className="scroll-x">
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="text-left text-meta text-fg-2">
              <th scope="col" className="border-b border-line-2 pr-3 pb-2 font-semibold">
                Tháng
              </th>
              <th scope="col" className="border-b border-line-2 px-3 pb-2 text-right font-semibold">
                Bức xạ (kWh/m²)
              </th>
              <th scope="col" className="border-b border-line-2 px-3 pb-2 text-right font-semibold">
                Nhiệt độ (°C)
              </th>
              <th scope="col" className="border-b border-line-2 pb-2 pl-3 text-right font-semibold">
                Mưa (mm)
              </th>
            </tr>
          </thead>
          {/* Cột số căn thẳng: bức xạ, nhiệt độ luôn 1 chữ số lẻ, lượng mưa làm tròn mm */}
          <tbody className="tnum">
            {context.monthly.map((month) => (
              <tr key={month.month}>
                <th scope="row" className="border-b border-line py-2 pr-3 text-left font-normal text-fg-2">
                  {MONTH_NAMES[month.month - 1]}
                </th>
                <td className="border-b border-line px-3 py-2 text-right">{formatFixed1(month.irradiationKwhPerM2)}</td>
                <td className="border-b border-line px-3 py-2 text-right">{formatFixed1(month.temperatureC)}</td>
                <td className="border-b border-line py-2 pl-3 text-right">{formatKwh(month.precipitationMm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {regional ? (
        <p className="text-meta text-fg-3">
          NASA POWER, trung bình các năm {metadata.startYear} đến {metadata.endYear}, có trọng số diện tích trên{' '}
          {regionalCoverageText(regional)} của {regional.regionName}.
          {degraded && ' Một phần điểm mẫu chưa có số liệu nên trung bình chỉ tính trên phần diện tích còn lại.'}{' '}
          {REGIONAL_CLIMATE_DISCLAIMER}
        </p>
      ) : (
        <p className="text-meta text-fg-3">
          NASA POWER, trung bình các năm {metadata.startYear} đến {metadata.endYear}
          {metadata.requestedLatitude != null && metadata.requestedLongitude != null && (
            <>
              {' '}
              tại toạ độ {formatCoordinates(metadata.requestedLatitude, metadata.requestedLongitude)} (làm tròn 0.01°)
            </>
          )}
          . {CLIMATE_DISCLAIMER}
        </p>
      )}
    </>
  )
}

function AssumptionDetails({ detail }: { detail: SimulationDetail }) {
  const { energy } = detail
  // Kịch bản sản lượng chính (có số liệu) dùng để ghi tổn hao và năm số liệu
  const primary = energy.scenarios.find(
    (scenario) => scenario.annualEnergyKwh != null && scenario.mountingPlace === energy.primaryMountingPlace,
  )
  const provider = primary?.provider
  const systemLoss = provider ? `${formatOne(provider.systemLossPercent)}%` : 'mặc định'
  const regional = energy.regional ?? null
  let source = regional ? 'số liệu bức xạ PVGIS trung bình khu vực' : 'số liệu bức xạ PVGIS'
  const yearMin = regional ? regional.providerYearMin : provider?.yearMin
  const yearMax = regional ? regional.providerYearMax : provider?.yearMax
  if (yearMin && yearMax) source += ` các năm ${yearMin} đến ${yearMax}`

  return (
    <More title="Giả định và giới hạn của mô phỏng">
      <ul className="list-disc space-y-1 pl-5 text-body text-fg-2">
        {energy.assumptions.map((assumption) => (
          <li key={assumption}>{assumptionText(assumption)}</li>
        ))}
        {detail.limitations.map((limitation) => (
          <li key={limitation}>{limitationText(limitation)}</li>
        ))}
      </ul>
      <p className="text-meta text-fg-3">
        Thuật toán {detail.algorithmVersion}. Tổn hao hệ thống {systemLoss}; {source}.
      </p>
      {regional && (
        <p className="text-meta text-fg-3">
          Khu vực {regional.regionName}: {regionalCoverageText(regional)}, ô lưới {formatOne(regional.cellKm)} km, ranh
          giới của {regional.boundary.publisher} ({regional.boundary.featurePcode}), bộ số liệu{' '}
          {regional.sourceDatasetVersion}. Đây là số Smart Solar tự tổng hợp, không phải số chính thức của PVGIS hay
          NASA POWER.
        </p>
      )}
    </More>
  )
}
