const { registerPlugin, WebPlugin } = require("@capacitor/core");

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

module.exports = { PactaraCamera: registerPlugin("PactaraCamera", { web: () => new PactaraCameraWeb() }) };
