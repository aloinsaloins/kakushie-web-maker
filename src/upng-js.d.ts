declare module 'upng-js' {
  interface DecodedPng {
    width: number
    height: number
  }

  interface UPNG {
    encode(
      buffers: ArrayBuffer[],
      width: number,
      height: number,
      colorCount: number,
    ): ArrayBuffer
    decode(buffer: ArrayBuffer): DecodedPng
    toRGBA8(image: DecodedPng): ArrayBuffer[]
  }

  const UPNG: UPNG
  export default UPNG
}
