/**
 * Per-OEM brand artwork resolution.
 *
 * An OEM binding may ship a `branding.json` next to its `oem.json`:
 *
 *   {
 *     "schemaVersion": 1,
 *     "kind": "sdkwork.oem.branding",
 *     "oem": "<key>",
 *     "logo": "assets/logo.png"
 *   }
 *
 * `logo` is relative to the binding directory and must resolve inside it. The
 * artwork is build-time identity (`OEM_BRANDING_SPEC.md` section 6): the Vite
 * plugin serves the selected binding's logo in development and emits it into
 * the build output, so a runtime profile never selects another image.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SCHEMA_VERSION = 1;
const BRANDING_KIND = 'sdkwork.oem.branding';
const OEM_KEY_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

export const OEM_BRAND_LOGO_URL = '/brand/logo.png';

export class OemBrandingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OemBrandingError';
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Resolve the optional brand artwork of one OEM binding.
 *
 * @param {string} rootDir repository root
 * @param {string} oemKey OEM binding key
 * @returns null | { oem: string, logoSource: string, logoBytes: Buffer, logoUrl: string }
 */
export function resolveOemBranding(rootDir, oemKey) {
  const key = String(oemKey ?? '').trim();
  if (key.length === 0) return null;
  if (!OEM_KEY_PATTERN.test(key)) {
    throw new OemBrandingError(`Invalid OEM key "${key}" for brand artwork lookup.`);
  }
  const bindingDir = path.resolve(rootDir, 'etc', 'oem', key);
  const configPath = path.join(bindingDir, 'branding.json');
  if (!existsSync(configPath)) return null;

  let config;
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new OemBrandingError(
      `${path.relative(rootDir, configPath).replaceAll('\\', '/')} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isPlainObject(config)) {
    throw new OemBrandingError(`${path.relative(rootDir, configPath)} must be a JSON object.`);
  }
  const allowedKeys = new Set(['schemaVersion', 'kind', 'oem', 'logo']);
  const unknownKeys = Object.keys(config).filter((field) => !allowedKeys.has(field));
  if (unknownKeys.length > 0) {
    throw new OemBrandingError(
      `${path.relative(rootDir, configPath)} declares unsupported field(s): ${unknownKeys.join(', ')}.`,
    );
  }
  if (config.schemaVersion !== SCHEMA_VERSION) {
    throw new OemBrandingError(`${path.relative(rootDir, configPath)} must declare schemaVersion ${SCHEMA_VERSION}.`);
  }
  if (config.kind !== BRANDING_KIND) {
    throw new OemBrandingError(`${path.relative(rootDir, configPath)} must declare kind ${BRANDING_KIND}.`);
  }
  if (config.oem !== key) {
    throw new OemBrandingError(
      `${path.relative(rootDir, configPath)} declares oem "${String(config.oem ?? '')}", expected "${key}".`,
    );
  }
  if (typeof config.logo !== 'string' || config.logo.trim().length === 0) {
    throw new OemBrandingError(`${path.relative(rootDir, configPath)} must declare a non-empty logo path.`);
  }

  const logoSource = path.resolve(bindingDir, config.logo.trim());
  const relativeLogo = path.relative(bindingDir, logoSource);
  if (
    relativeLogo.length === 0
    || path.isAbsolute(relativeLogo)
    || relativeLogo === '..'
    || relativeLogo.startsWith(`..${path.sep}`)
  ) {
    throw new OemBrandingError(
      `${path.relative(rootDir, configPath)} logo "${config.logo}" must stay inside etc/oem/${key}/.`,
    );
  }
  if (!existsSync(logoSource) || !statSync(logoSource).isFile()) {
    throw new OemBrandingError(
      `${path.relative(rootDir, configPath)} logo "${config.logo}" does not resolve to a file.`,
    );
  }
  const logoBytes = readFileSync(logoSource);
  if (logoBytes.length === 0) {
    throw new OemBrandingError(`${path.relative(rootDir, logoSource)} is empty.`);
  }
  if (logoBytes.length > MAX_LOGO_BYTES) {
    throw new OemBrandingError(
      `${path.relative(rootDir, logoSource)} is ${logoBytes.length} bytes; the OEM logo limit is ${MAX_LOGO_BYTES} bytes.`,
    );
  }
  if (!PNG_SIGNATURE.every((byte, index) => logoBytes[index] === byte)) {
    throw new OemBrandingError(`${path.relative(rootDir, logoSource)} must be a PNG image.`);
  }

  return { oem: key, logoSource, logoBytes, logoUrl: OEM_BRAND_LOGO_URL };
}

/**
 * Validate every branding file declared by the OEM catalog.
 *
 * @param {string} rootDir repository root
 * @returns {{ oem: string, logoUrl: string | null }[]}
 */
export function validateOemBrandingSet(rootDir) {
  const catalogPath = path.join(rootDir, 'etc', 'oem', 'oem.catalog.json');
  if (!existsSync(catalogPath)) return [];
  let catalog;
  try {
    catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  } catch (error) {
    throw new OemBrandingError(
      `etc/oem/oem.catalog.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const keys = isPlainObject(catalog?.oems) ? Object.keys(catalog.oems) : [];
  return keys.map((key) => {
    const branding = resolveOemBranding(rootDir, key);
    return { oem: key, logoUrl: branding?.logoUrl ?? null };
  });
}

/**
 * Vite plugin that serves and emits the selected OEM's configured logo.
 *
 * @param {{ rootDir: string, oemKey?: string }} options
 * @returns Vite plugin
 */
export function createOemBrandingVitePlugin({ rootDir, oemKey }) {
  const configRoot = path.resolve(rootDir);
  const selectedKey = String(oemKey ?? '').trim();
  const branding = selectedKey.length === 0 ? null : resolveOemBranding(configRoot, selectedKey);
  return {
    name: 'sdkwork-oem-branding',
    resolveId(id) {
      return id === 'virtual:oem-branding' ? '\0virtual:oem-branding' : null;
    },
    load(id) {
      if (id !== '\0virtual:oem-branding') return null;
      const logoUrl = branding?.logoUrl ?? null;
      return [
        `export const brandLogoUrl = ${logoUrl === null ? 'undefined' : JSON.stringify(logoUrl)};`,
        `export const brandLogoOem = ${selectedKey.length === 0 ? 'undefined' : JSON.stringify(selectedKey)};`,
      ].join('\n');
    },
    configureServer(server) {
      if (!branding) return;
      server.middlewares.use((request, response, next) => {
        const method = request.method ?? 'GET';
        if (method !== 'GET' && method !== 'HEAD') {
          next();
          return;
        }
        const pathname = (request.url ?? '').split('?')[0];
        if (pathname !== branding.logoUrl) {
          next();
          return;
        }
        response.statusCode = 200;
        response.setHeader('Content-Type', 'image/png');
        response.setHeader('Cache-Control', 'no-cache');
        response.setHeader('Content-Length', String(branding.logoBytes.length));
        response.end(method === 'HEAD' ? undefined : branding.logoBytes);
      });
    },
    generateBundle() {
      if (!branding) return;
      this.emitFile({
        type: 'asset',
        fileName: branding.logoUrl.replace(/^\//u, ''),
        source: branding.logoBytes,
      });
    },
    transformIndexHtml(html) {
      if (!branding) return html;
      if (html.includes(`href="${branding.logoUrl}"`) || html.includes(`href='${branding.logoUrl}'`)) {
        return html;
      }
      const link = `    <link rel="icon" type="image/png" href="${branding.logoUrl}" />\n`;
      return html.includes('</head>') ? html.replace('</head>', `${link}  </head>`) : html;
    },
  };
}
