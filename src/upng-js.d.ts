declare module 'upng-js' {
  interface UPNG {
    encode(
      buffers: ArrayBuffer[],
      width: number,
      height: number,
      colorCount: number,
    ): ArrayBuffer
  }

  const UPNG: UPNG
  export default UPNG
}
