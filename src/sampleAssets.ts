export interface SampleAssetSet {
  base: string
  foreground: string
  hidden: string
  hiddenForeground: string
}

const svgDataUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/**
 * Rights-safe, self-contained artwork used by the editor demo.  Keeping the
 * assets as data URLs means the sample works offline and adds no network
 * request to the image editing path.
 */
export const SAMPLE_ASSETS: SampleAssetSet = {
  base: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stop-color="#dff5ff"/><stop offset="1" stop-color="#fef1dc"/>
        </linearGradient>
        <radialGradient id="fur">
          <stop stop-color="#fff7e9"/><stop offset="1" stop-color="#d89050"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="1200" fill="url(#sky)"/>
      <circle cx="190" cy="195" r="75" fill="#fff" opacity=".55"/>
      <circle cx="1010" cy="255" r="110" fill="#fff" opacity=".38"/>
      <path d="M0 870 Q260 760 520 870 T1200 850 V1200 H0Z" fill="#86b987"/>
      <ellipse cx="600" cy="815" rx="270" ry="300" fill="url(#fur)"/>
      <path d="M385 600 430 325 565 510M815 600 770 325 635 510" fill="#c87943" stroke="#8c4d31" stroke-width="20" stroke-linejoin="round"/>
      <ellipse cx="600" cy="600" rx="235" ry="210" fill="#eeb879"/>
      <circle cx="520" cy="590" r="25" fill="#292526"/><circle cx="680" cy="590" r="25" fill="#292526"/>
      <path d="M600 630 575 660h50z" fill="#a55a58"/><path d="M600 660q-45 55-90 5m90-5q45 55 90 5" fill="none" stroke="#5b4238" stroke-width="14" stroke-linecap="round"/>
      <path d="M470 690q130 75 260 0" fill="none" stroke="#fff4dc" stroke-width="35" stroke-linecap="round" opacity=".8"/>
    </svg>`),
  foreground: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <radialGradient id="fur"><stop stop-color="#fff7e9"/><stop offset="1" stop-color="#d89050"/></radialGradient>
      </defs>
      <ellipse cx="600" cy="815" rx="270" ry="300" fill="url(#fur)"/>
      <path d="M385 600 430 325 565 510M815 600 770 325 635 510" fill="#c87943" stroke="#8c4d31" stroke-width="20" stroke-linejoin="round"/>
      <ellipse cx="600" cy="600" rx="235" ry="210" fill="#eeb879"/>
      <circle cx="520" cy="590" r="25" fill="#292526"/><circle cx="680" cy="590" r="25" fill="#292526"/>
      <path d="M600 630 575 660h50z" fill="#a55a58"/><path d="M600 660q-45 55-90 5m90-5q45 55 90 5" fill="none" stroke="#5b4238" stroke-width="14" stroke-linecap="round"/>
      <path d="M470 690q130 75 260 0" fill="none" stroke="#fff4dc" stroke-width="35" stroke-linecap="round" opacity=".8"/>
    </svg>`),
  hidden: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#202850"/>
      <circle cx="600" cy="600" r="430" fill="#f5e9c9"/>
      <path d="M390 470 430 130 560 430M810 470 770 130 640 430" fill="#f7f3ea" stroke="#b9a98e" stroke-width="20" stroke-linejoin="round"/>
      <ellipse cx="600" cy="670" rx="300" ry="350" fill="#f7f3ea"/>
      <circle cx="500" cy="610" r="32" fill="#384158"/><circle cx="700" cy="610" r="32" fill="#384158"/>
      <path d="M600 680 565 715h70z" fill="#d99898"/><path d="M600 716q-55 70-110 10m110-10q55 70 110 10" fill="none" stroke="#71665d" stroke-width="16" stroke-linecap="round"/>
      <circle cx="160" cy="170" r="8" fill="#fff"/><circle cx="1040" cy="260" r="11" fill="#fff"/><circle cx="980" cy="970" r="7" fill="#fff"/>
    </svg>`),
  hiddenForeground: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <path d="M390 470 430 130 560 430M810 470 770 130 640 430" fill="#f7f3ea" stroke="#b9a98e" stroke-width="20" stroke-linejoin="round"/>
      <ellipse cx="600" cy="670" rx="300" ry="350" fill="#f7f3ea"/>
      <circle cx="500" cy="610" r="32" fill="#384158"/><circle cx="700" cy="610" r="32" fill="#384158"/>
      <path d="M600 680 565 715h70z" fill="#d99898"/><path d="M600 716q-55 70-110 10m110-10q55 70 110 10" fill="none" stroke="#71665d" stroke-width="16" stroke-linecap="round"/>
    </svg>`),
}
