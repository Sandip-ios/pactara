import { registerPlugin, WebPlugin } from "@capacitor/core";

/** Browsers and Android have no native camera: every call says so, and the app keeps its web camera. */
class PactaraCameraWeb extends WebPlugin {
  async isAvailable() { return { available: false }; }
  async start() { throw this.unavailable("The native camera is only in the iPhone app."); }
  async stop() {}
  async flip() { throw this.unavailable("The native camera is only in the iPhone app."); }
  async setFilter() {}
  async getFilterPreviews() { throw this.unavailable("The native camera is only in the iPhone app."); }
  async startRecording() { throw this.unavailable("The native camera is only in the iPhone app."); }
  async stopRecording() { throw this.unavailable("The native camera is only in the iPhone app."); }
}

export const PactaraCamera = registerPlugin("PactaraCamera", { web: () => new PactaraCameraWeb() });
