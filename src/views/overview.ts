import { icon } from "../icons.ts";
import {
  L,
  getLang,
  translateAlert,
  translateForecast,
  translateHealthExplanation,
} from "../i18n.ts";
import type { AppState, Disk, HealthForecast, History } from "../types";
import { escape as e, formatInterface } from "../ui.ts";
import {
  chart,
  clampPercent,
  date,
  fmt,
  fmtBytes,
  fmtVolume,
  heading,
  metricCard,
  pill,
} from "./helpers.ts";

export interface OverviewViewProps {
  disk: Disk;
  state: AppState | null;
  history: History[];
  healthForecast: HealthForecast | null;
}

export function forecastCard(d: Disk, healthForecast: HealthForecast | null): string {
  const lang = getLang();
  const fc = healthForecast;
  const isHdd = d.type.includes("HDD");
  const tFc = fc ? translateForecast(fc, isHdd, lang) : null;
  if (!fc || !fc.ready) {
    return `<article class="card forecast-card">
      <div class="section-title">
        <div>
          <h2>${L("Ömür &amp; Sağlık Öngörüsü", "Endurance &amp; Health Forecast")}</h2>
          <p>${L("Gerçek yerel ölçüm geçmişine dayalı eğilim analizi", "Trend analysis based on local telemetry history")}</p>
        </div>
        ${pill(L("Veri birikiyor", "Collecting samples"))}
      </div>
      <div class="forecast-placeholder">
        ${icon("clock")}
        <div>
          <strong>${L("Öngörü için birkaç saatlik ölçüm geçmişi birikiyor", "Collecting a few hours of local history for projection")}</strong>
          <p>${e(tFc?.summary || L("Günlük yazma hızı, tahmini kalan ömür ve 7 günlük hata eğilimi en az 1 saat aralıklı iki yerel ölçümden sonra hesaplanır.", "Average daily writes, estimated remaining life, and 7-day error trends require at least two local measurements taken at least 1 hour apart."))}</p>
        </div>
      </div>
    </article>`;
  }
  const risk =
    fc.risk_level === "critical"
      ? "critical"
      : fc.risk_level === "warning"
        ? "warning"
        : "ok";
  const riskLabel =
    risk === "critical"
      ? L("Yüksek Risk", "High Risk")
      : risk === "warning"
        ? L("İzleme Önerilir", "Monitor Closely")
        : L("Kararlı Eğilim", "Stable Trend");
  const pDelta = Number(fc.pending_delta_7d ?? 0);
  const rDelta = Number(fc.reallocated_delta_7d ?? 0);
  const uDelta = Number(fc.uncorrectable_delta_7d ?? 0);
  const anyDelta = pDelta > 0 || rDelta > 0 || uDelta > 0;
  const deltaText = anyDelta
    ? [
        pDelta > 0 ? `+${pDelta} ${L("bekleyen", "pending")}` : "",
        rDelta > 0 ? `+${rDelta} ${L("eşlenen", "reallocated")}` : "",
        uDelta > 0 ? `+${uDelta} ${L("düzeltilemeyen", "uncorrectable")}` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : L("7 gün hata artışı: 0", "7d error growth: 0");
  const yearsText =
    fc.estimated_remaining_years != null
      ? fc.estimated_remaining_years >= 20
        ? L("20+ yıl", "20+ yr")
        : `~${fmt(fc.estimated_remaining_years, 1)} ${L("yıl", "yr")}`
      : isHdd
        ? L("Sayaç tabanlı", "Counter-based")
        : L("Hesaplanamadı", "Unavailable");
  return `<article class="card forecast-card forecast-${risk}">
    <div class="section-title">
      <div>
        <h2>${L("Ömür &amp; Sağlık Öngörüsü", "Endurance &amp; Health Forecast")}</h2>
        <p>${fc.sample_count ? `${fmt(fc.sample_count)} ${L("yerel ölçüm", "local samples")}` : L("Yerel ölçüm geçmişi", "Local sample history")}${fc.span_hours ? ` · ${fmt(fc.span_hours, 1)} ${L("saat aralık", "h span")}` : ""}</p>
      </div>
      <div class="inline-actions">
        ${pill(deltaText, anyDelta ? (uDelta > 0 || pDelta > 0 ? "critical" : "warning") : "ok")}
        ${pill(riskLabel, risk)}
      </div>
    </div>
    <div class="forecast-metrics">
      <div><span>${L("Günlük yazma", "Daily writes")}</span><strong>${fc.daily_written_gb != null ? `${fmt(fc.daily_written_gb, 1)} ${L("GB/gün", "GB/day")}` : "—"}</strong></div>
      <div><span>${L("Tahmini kalan ömür", "Est. remaining life")}</span><strong>${yearsText}</strong></div>
      <div><span>${L("7 gün ort. sıcaklık", "7d avg temperature")}</span><strong>${fc.temp_avg_7d != null ? `${fmt(fc.temp_avg_7d, 1)} °C` : "—"}</strong></div>
    </div>
    ${tFc?.summary ? `<p class="forecast-summary">${e(tFc.summary)}</p>` : ""}
    ${tFc?.advice ? `<p class="forecast-advice">${icon("shield")}<span>${e(tFc.advice)}</span></p>` : ""}
  </article>`;
}

export function hasSurfaceSigns(d: Disk): boolean {
  return d.smart.some(
    (r) =>
      ["5", "196", "197", "198", "media_errors"].includes(r.id) &&
      Number.parseFloat(String(r.raw).replace(/[^\d.]/g, "")) > 0,
  );
}

export function startGuide(d: Disk, status: string): string {
  const isHdd = d.type.includes("HDD");
  const surfaceFirst = status !== "ok" || hasSurfaceSigns(d);
  const step = (
    key: "optimize" | "surface" | "recovery",
    no: string,
    ico: string,
    title: string,
    text: string,
    cta: string,
    when: string,
  ) => {
    const recommended =
      (key === "optimize" && !surfaceFirst) || (key === "surface" && surfaceFirst);
    return `<article class="quick-hero-card guide-step ${key}-spot ${recommended ? "recommended" : ""}">
      <div class="quick-hero-top"><span class="guide-no">${no}</span>${recommended ? pill(L("Önce bunu yapın", "Start here"), "ok") : `<span class="guide-when">${e(when)}</span>`}</div>
      <h2>${icon(ico)}${e(title)}</h2>
      <p>${e(text)}</p>
      <div class="quick-hero-actions"><button type="button" class="button ${recommended || key === "recovery" ? "primary" : ""}" data-goto="${key}">${e(cta)}${icon("arrow")}</button></div>
    </article>`;
  };
  return `<section class="overview-quick-actions" aria-label="${L("Tanılama ve işlem kısayolları", "Diagnostics & actions")}">
    ${step("optimize", "1", "bolt", L("Politika & Katmanlama", "Policies & Tiering"), isHdd ? L("Yazma önbelleği, APM ve dosya düzenini güvenli politikayla uygular.", "Applies write caching, APM, and layout policies safely.") : L("TRIM, PCIe ASPM, yazma önbelleği ve SLC koruması uygular.", "Applies TRIM, PCIe ASPM, write cache, and SLC protection."), L("Politika & Katman", "Policies & Tiering"), L("Her disk için", "For every drive"))}
    ${step("surface", "2", "surface", L("Yüzey & LBA Taraması", "Surface & LBA Scan"), isHdd ? L("Tam salt-okunur LBA taramasıyla zayıf sektörleri bulur ve izole eder.", "Runs read-only LBA scan to locate and isolate weak sectors.") : L("Salt-okunur LBA haritası çıkarır; yavaş blokları taze hücrelere taşır.", "Builds read-only LBA map and relocates slow stale blocks."), L("Yüzeyi tara", "Scan surface"), surfaceFirst ? L("Uyarı var", "Alerts present") : L("Yavaşlık veya uyarı varsa", "If slow or warned"))}
    ${step("recovery", "?", "recover", L("Salt-Okunur Kurtarma", "Read-Only Recovery"), L("VSS, $MFT ve imza kazıma ile silinen dosya/uygulamaları geri getirir.", "Recovers deleted files and apps from VSS, $MFT, and carving."), L("Silinenleri bul", "Find deleted items"), L("Sadece dosya kaybettiyseniz", "If files were lost"))}
  </section>`;
}

function spaceUsedCard(volumes: Disk["volumes"]): string {
  const label = L("Kullanılan alan", "Space used");
  if (!volumes.length) {
    return metricCard(label, "—", L("Windows bölüm eşlemesi yok", "No mapped Windows volume"), "surface");
  }
  let capacity = 0;
  let free = 0;
  for (const { size_bytes: size, free_bytes: available } of volumes) {
    if (
      size === null || !Number.isFinite(size) || size <= 0 ||
      available === null || !Number.isFinite(available) || available < 0 || available > size
    ) {
      return metricCard(label, "—", L("Bölüm verileri eksik", "Incomplete volume data"), "surface");
    }
    capacity += size;
    free += available;
  }
  const used = clampPercent((1 - free / capacity) * 100);
  return metricCard(label, `${used}<small>%</small>`, `${fmtBytes(free)} ${L("boş alan", "free")}`, "surface");
}

export function overviewView(props: OverviewViewProps): string {
  const { disk: d, state, history, healthForecast } = props;
  const lang = getLang();
  const health = d.health.percent === null ? null : clampPercent(d.health.percent);
  const warnings = d.alerts.filter((a) => a.level !== "info");
  const c =
    d.health.status === "critical"
      ? "critical"
      : warnings.length
        ? "warning"
        : "ok";
  // Keep the existing action recommendation independent from the health ring.
  const healthStatus = d.health.status === "warning" && c === "ok" ? "warning" : c;
  const ifaceLabel = d.interface
    ? formatInterface(d.interface, d.type)
    : L("Arayüz bilgisi yok", "No interface reported");
  const linkLabel =
    d.bus_link?.current ??
    (d.interface ? formatInterface(d.interface, d.type) : L("Bilinmiyor", "Unknown"));
  const healthExp = translateHealthExplanation(d, lang);
  const rawTemp = d.metrics.temperature_c;
  const temp = typeof rawTemp === "number" && Number.isFinite(rawTemp) ? rawTemp : null;
  const relevantInfo = d.health.status === "warning" && d.health.method === "nvme-remaining-endurance"
    ? d.alerts.filter((a) => a.level === "info" && a.code === "num_err_log_entries")
    : [];
  const translatedWarnings = [...warnings, ...relevantInfo].map((a) => {
    const translated = translateAlert(a, lang);
    return {
      ...a,
      ...translated,
      detail: a.level === "info" && a.code === "num_err_log_entries"
        ? `${L("NVMe hata günlüğü kayıtları bu sağlık uyarısını etkiler.", "NVMe error log entries contribute to this health warning.")} ${translated.detail}`
        : translated.detail,
    };
  });
  const criticalDetail = translatedWarnings.find((a) => a.level === "critical")?.detail;
  return `${heading(d, L("DİSK DURUMU", "DRIVE OVERVIEW"), d.model, L("Diskinizin durumu tek bakışta. Ne yapacağınızı bilmiyorsanız aşağıdaki sırayı izleyin.", "Your drive status at a glance. Follow the steps below if you're unsure where to start."), "", state?.updated_at)}
    ${startGuide(d, c)}
    <section class="overview-grid" aria-label="${L("Disk sağlık özeti", "Drive health summary")}">
      <article class="card health-card"><div class="card-title">${icon("shield")}<h2>${L("Sağlık ve dayanım", "Health &amp; endurance")}</h2><span class="card-tag">SMART</span></div><div class="health-main"><div class="health-ring ${healthStatus}"><svg viewBox="0 0 160 160" aria-hidden="true"><circle class="ring-track" cx="80" cy="80" r="67"/><circle class="ring-progress" cx="80" cy="80" r="67" stroke-dasharray="421" stroke-dashoffset="${health === null ? 421 : 421 * (1 - health / 100)}"/></svg><div><strong>${health ?? "—"}<small>${health === null ? "" : "%"}</small></strong><span>${health === null ? L("BİLİNMİYOR", "UNKNOWN") : L("KALAN DAYANIM", "ENDURANCE LEFT")}</span></div></div><div class="health-description">${pill(healthStatus === "critical" ? L("Kritik", "Critical") : health === null ? L("Puan doğrulanamadı", "Score unverified") : healthStatus === "ok" ? L("Normal durumda", "Healthy") : L("İnceleme önerilir", "Attention advised"), healthStatus)}<h3>${healthStatus === "critical" ? L("Önce verilerinizi koruyun.", "Protect your data first.") : health === null ? L("Daha fazla veri gerekli", "More data required") : healthStatus === "ok" ? L("Diskiniz iyi görünüyor.", "Your drive looks healthy.") : L("Önce verilerinizi koruyun.", "Protect your data first.")}</h3><p>${e(health === null ? (healthStatus === "critical" ? criticalDetail ?? healthExp : healthExp) : (translatedWarnings[0]?.detail ?? (healthStatus !== "ok" ? healthExp : L("İzlenen sağlık alanlarında bir uyarı bulunmuyor. Düzenli yedek almayı unutmayın.", "No warnings in monitored SMART attributes. Continue maintaining regular backups."))))}</p></div></div><details class="health-method" data-details-key="health-method"><summary>${L("Bu değer nasıl hesaplanıyor?", "How is this score calculated?")}${icon("chevron")}</summary><p>${e(healthExp)}</p></details></article>
      <article class="card temperature-card"><div class="card-title">${icon("temperature")}<h2>${L("Sıcaklık", "Temperature")}</h2><span class="mini-status ${temp !== null && temp >= 55 ? "warning" : ""}">${temp === null ? L("Bilinmiyor", "Unknown") : temp >= 55 ? L("Yüksek", "High") : L("Normal", "Normal")}</span></div><div class="temperature-value">${fmt(temp)}<span>°C</span></div><div class="temperature-scale"><span></span>${temp === null ? "" : `<i style="left:${Math.min(96, Math.max(2, temp))}%"></i>`}</div><div class="scale-labels"><span>0 °C</span><span>50 °C</span><span>100 °C</span></div><p class="muted">${temp === null ? L("Aygıt bu ölçümü bildirmedi.", "Device did not report temperature.") : L("Üreticinin bildirdiği anlık sıcaklık.", "Real-time vendor sensor reading.")}</p></article>
      ${metricCard(L("Toplam yazılan", "Total written"), fmtBytes(d.metrics.written_bytes), L("Ömür boyu host yazması", "Lifetime host writes"), "export")}
      ${metricCard(L("Çalışma süresi", "Power-on time"), `${fmt(d.metrics.power_on_hours)} <small>${L("saat", "hrs")}</small>`, `${fmt(d.metrics.power_cycles)} ${L("güç döngüsü", "power cycles")}`, "clock")}
      ${metricCard(L("Disk kapasitesi", "Drive capacity"), fmtBytes(d.metrics.capacity_bytes), `${e(ifaceLabel)}`, "disk")}
      ${spaceUsedCard(d.volumes)}
    </section>
    ${forecastCard(d, healthForecast)}
    <div class="two-columns overview-lower"><article class="card"><div class="section-title"><div><h2>${L("Sıcaklık geçmişi", "Temperature history")}</h2><p>${state?.source === "replay" ? L("Kayıt dosyasının gerçek yakalama zamanı", "Snapshot capture timestamp") : L("Yerel geçmiş · son 720 ölçüm", "Local history · last 720 samples")}</p></div><span class="chart-key"><i></i>${L("Sıcaklık", "Temp")}</span></div>${chart(
      history.map((v) => v.temperature_c),
      "var(--accent)",
      L("Kaydedilmiş sıcaklık ölçümleri", "Recorded temperature history"),
    )}<div class="chart-footer"><span>${history.length ? date(history[0].time) : L("Ölçüm bekleniyor", "Waiting for samples")}</span><span>${history.length === 1 ? L("1 gerçek ölçüm · eğilim için daha fazla örnek gerekli", "1 real measurement · collect more for trend") : `${history.length} ${L("ölçüm", "samples")}`}</span></div></article><article class="card"><div class="section-title"><div><h2>${L("Dikkat edilmesi gerekenler", "Health notices")}</h2><p>${L("Diskin bildirdiği uyarılar", "Alerts reported by the drive")}</p></div><span class="small-count">${translatedWarnings.length}</span></div>${
      translatedWarnings.length
        ? translatedWarnings
            .filter((a, index) => index < 3 || a.level === "info")
            .map(
              (a) =>
                `<div class="notice-row ${e(a.level)}"><span class="notice-icon">${icon(a.level === "info" ? "info" : "alert")}</span><div><strong>${e(a.title)}</strong><p>${e(a.detail)}</p></div></div>`,
            )
            .join("")
        : healthStatus === "critical" || healthStatus === "warning"
          ? `<div class="notice-row ${healthStatus}"><span class="notice-icon">${icon("alert")}</span><div><strong>${healthStatus === "critical" ? L("Kritik disk sağlığı durumu", "Critical drive health") : L("Disk sağlığı uyarısı", "Drive health warning")}</strong><p>${L("Diskin bildirdiği sağlık durumunu inceleyin.", "Review the reported drive health status.")}</p></div></div>`
          : `<div class="all-clear">${icon("check")}<div><strong>${L("Etkin sağlık uyarısı yok", "No active health warnings")}</strong><p>${L("Düzenli yedek ve izleme ile devam edin.", "Maintain regular backups and monitoring.")}</p></div></div>`
    }</article></div>
    <article class="card volume-card"><div class="section-title"><div><h2>${L("Bölümler ve disk bilgisi", "Volumes &amp; hardware details")}</h2><p>${L("Kimliği doğrulanmış Windows eşlemesi", "Verified Windows partition mapping")}</p></div>${pill(state?.admin ? L("Yönetici erişimi", "Administrator access") : L("Standart erişim", "Standard access"))}</div>${
      d.volumes.length
        ? `<div class="volumes">${d.volumes
            .map((v) => {
              const used =
                v.size_bytes && v.free_bytes !== null
                  ? clampPercent((1 - v.free_bytes / v.size_bytes) * 100)
                  : null;
              return `<div class="volume"><span class="volume-letter">${e(fmtVolume(v.letter))}</span><div><strong>${e(v.label || L("Yerel Disk", "Local Disk"))}<small>${e(v.filesystem)}</small></strong><div class="volume-track"><span style="width:${used ?? 0}%" class="${used !== null && used > 90 ? "warning" : ""}"></span></div><p>${fmtBytes(v.free_bytes)} ${L("boş", "free")} <span>/ ${fmtBytes(v.size_bytes)}</span></p></div><b>${used === null ? "—" : used + "%"}</b></div>`;
            })
            .join("")}</div>`
        : `<div class="inline-empty">${icon("info")}${
            state?.source === "live" && d.os_disk_number != null
              ? L(
                  `Disk Windows Disk ${d.os_disk_number} ile eşleşti, ancak harf atanmış bir Windows bölümü bulunamadı (harfsiz, biçimlendirilmemiş veya çok diskli dinamik/RAID birim olabilir).`,
                  `Matched to Windows Disk ${d.os_disk_number}, but no mounted Windows volume with a drive letter was found (unmounted, raw, or multi-disk dynamic/RAID volume).`,
                )
              : L(
                  "Bu kaynakta güvenilir bölüm eşlemesi yok. Kapasite ve doluluk tahmin edilmiyor.",
                  "No verified Windows volume mapping available on this source.",
                )
          }</div>`
    }<div class="device-facts"><div>${L("Seri numarası", "Serial number")}<strong>${e(d.serial ?? L("Bilinmiyor", "Unknown"))}</strong></div><div>Firmware<strong>${e(d.firmware ?? L("Bilinmiyor", "Unknown"))}</strong></div><div>${L("Bağlantı hattı", "Bus link")}<strong>${e(linkLabel)}${d.bus_link?.bottleneck ? ` · ${L("Darboğaz", "Bottleneck")}` : ""}</strong></div><div>${L("Hizalama / Önbellek", "Alignment / Write cache")}<strong>${d.optimization?.aligned_4k === true ? L("4K Hizalı", "4K Aligned") : d.optimization?.aligned_4k === false ? L("Hizasız", "Misaligned") : "—"} · ${d.optimization?.write_cache?.enabled === true ? L("Önbellek açık", "Cache on") : d.optimization?.write_cache?.enabled === false ? L("Önbellek kapalı", "Cache off") : "—"}</strong></div><div>${L("Aygıt yolu", "Device path")}<strong>${e(d.device)}</strong></div><div>${L("TRIM desteği", "TRIM support")}<strong>${d.capabilities.trim === null ? L("Bilinmiyor", "Unknown") : d.capabilities.trim ? L("Destekleniyor", "Supported") : L("Bildirilmedi", "Not reported")}</strong></div></div></article>`;
}
