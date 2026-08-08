export interface SampleAssetSet {
  base: string
  overlay: string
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
  overlay: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760">
      <defs>
        <linearGradient id="wing" x2="0" y2="1">
          <stop stop-color="#fff"/><stop offset="1" stop-color="#b8e7ff"/>
        </linearGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="12" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <g fill="url(#wing)" stroke="#fff" stroke-width="18" stroke-linejoin="round" filter="url(#glow)" opacity=".96">
        <path d="M555 620C410 560 290 670 90 705c100-90 110-160 15-225 145 15 220-15 165-145 130 65 195 45 185-100 90 115 125 245 100 385Z"/>
        <path d="M645 620c145-60 265 50 465 85-100-90-110-160-15-225-145 15-220-15-165-145-130 65-195 45-185-100-90 115-125 245-100 385Z"/>
      </g>
      <circle cx="600" cy="205" r="105" fill="none" stroke="#fff5b5" stroke-width="30" filter="url(#glow)"/>
    </svg>`),
}
