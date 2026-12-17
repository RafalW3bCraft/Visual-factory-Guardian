// Share the same quality decision across the tour and the simulation.
// No renderer information leaves the browser.
export function graphicsProfile(): "standard" | "light" | "fallback" {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return "fallback";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const software =
      ext &&
      /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(
        gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return software ? "light" : "standard";
  } catch {
    return "fallback";
  }
}
