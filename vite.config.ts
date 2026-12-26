// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { photoAddresses } from "./scripts/photo-addresses";

// Meal and workout photos get a year-long address under /assets/ in the build (scripts/photo-addresses.ts).
const photos = photoAddresses();
const building = process.argv.includes("build");

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  plugins: [photos.plugin],
  vite: {
    // Only the build has the copies; the dev server keeps the plain /meal-photos and /plan-setup addresses.
    define: building ? photos.define : {},
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              // Libraries go in their own files, apart from the app's code, so a publish that only
              // changes app code leaves their file names (and the phone's cached copies) untouched:
              //  - vendor-react: React itself;
              //  - vendor-libs: the other libraries the first screen needs ("$initial"), nothing more;
              //  - vendor-icons: the remaining icons as one file instead of one request each.
              // The list is explicit on purpose: a group also takes what its modules import, and the
              // framework's start entry imports the app, which would pull every screen in with it.
              codeSplitting: {
                groups: [
                  { name: "vendor-react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
                  {
                    name: "vendor-libs",
                    test: /node_modules[\\/](@tanstack[\\/](router-core|react-router|history|store|react-store|query-core|react-query)|@supabase|@radix-ui|@capacitor[\\/]core|zod|sonner|vaul|seroval|seroval-plugins|tailwind-merge|clsx|class-variance-authority|lucide-react|tslib|iceberg-js|tiny-invariant|tiny-warning|use-sync-external-store|react-remove-scroll|react-remove-scroll-bar|react-style-singleton|use-callback-ref|use-sidecar|aria-hidden|@floating-ui)[\\/]/,
                    tags: ["$initial"],
                    priority: 20,
                  },
                  { name: "vendor-icons", test: /node_modules[\\/]lucide-react[\\/]/, priority: 10 },
                ],
              },
            },
          },
        },
      },
    },
    ssr: {
      // Capacitor plugin ships extensionless ESM imports that Node cannot resolve.
      // Bundle it through Vite instead of leaving it external during SSR.
      noExternal: [
        "@revenuecat/purchases-capacitor",
        "@revenuecat/purchases-typescript-internal-esm",
      ],

    },
  },
});

