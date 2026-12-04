/**
 * Parse multipart FormData to object matching PHP $_POST structure.
 * Handles nested objects (seller[name], items[0][qty]) and file uploads.
 */

export type FormValue = string | FormValue[] | { [key: string]: FormValue };

export interface ParsedFormData {
  [key: string]: FormValue;
}

export interface ParsedFiles {
  [key: string]: {
    data: ArrayBuffer;
    size: number;
    type: string;
    name: string;
  };
}

function asFormBranch(value: ParsedFormData | FormValue[] | FormValue | undefined): ParsedFormData | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  return null;
}

/**
 * Parse FormData into nested object structure.
 * Converts:
 *   seller[name] -> { seller: { name: value } }
 *   items[0][qty] -> { items: [{ qty: value }] }
 */
export function parseFormData(formData: FormData): {
  post: ParsedFormData;
  files: ParsedFiles;
} {
  const post: ParsedFormData = {};
  const files: ParsedFiles = {};

  for (const [key, value] of formData.entries()) {
    // Handle files. Node 18 has no global File, so check the shape instead of instanceof.
    if (typeof value !== 'string') {
      // Skip if no file selected
      if (value.size === 0 && value.name === '') {
        continue;
      }
      // Files will be handled separately in Next.js
      // For now, we'll store a reference
      files[key] = {
        data: new ArrayBuffer(0), // Will be filled by caller
        size: value.size,
        type: value.type,
        name: value.name,
      };
      continue;
    }

    // Parse nested keys like seller[name] or items[0][qty]
    const match = key.match(/^([^\[]+)(?:\[([^\]]*)\])+$/);
    
    if (!match) {
      // Simple key
      post[key] = value;
      continue;
    }

    // Extract all bracket parts
    const parts: string[] = [match[1]];
    let remaining = key.slice(match[1].length);
    
    while (remaining) {
      const bracketMatch = remaining.match(/^\[([^\]]*)\]/);
      if (!bracketMatch) break;
      parts.push(bracketMatch[1]);
      remaining = remaining.slice(bracketMatch[0].length);
    }

    // Walk seller[name] and items[0][price] into nested objects and arrays.
    let current: ParsedFormData | FormValue[] = post;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      const nextIsIndex = /^\d+$/.test(parts[i + 1]);
      const container: FormValue[] | ParsedFormData = nextIsIndex ? [] : {};

      if (Array.isArray(current)) {
        const index = parseInt(part, 10);
        const existing = current[index];
        if (Array.isArray(existing) || asFormBranch(existing)) {
          current = existing as FormValue[] | ParsedFormData;
        } else {
          current[index] = container;
          current = container;
        }
        continue;
      }

      const existing = current[part];
      if (Array.isArray(existing) || asFormBranch(existing)) {
        current = existing as FormValue[] | ParsedFormData;
      } else {
        current[part] = container;
        current = container;
      }
    }

    const lastPart = parts[parts.length - 1];
    if (Array.isArray(current)) {
      if (/^\d+$/.test(lastPart)) current[parseInt(lastPart, 10)] = value;
    } else {
      current[lastPart] = value;
    }
  }

  return { post, files };
}

/**
 * Convert a Next.js Request with FormData to invoice build format.
 * Handles file uploads by reading them into memory.
 */
export async function parseInvoiceFormData(request: Request): Promise<{
  post: ParsedFormData;
  files: ParsedFiles;
}> {
  const formData = await request.formData();
  const { post, files } = parseFormData(formData);

  // Read file contents
  for (const key of Object.keys(files)) {
    const file = formData.get(key);
    if (file && typeof file !== 'string') {
      const buffer = await file.arrayBuffer();
      files[key].data = buffer;
    }
  }

  return { post, files };
}

/**
 * Helper to convert File objects in FormData for invoice building.
 * Returns files in the format expected by buildInvoice().
 */
export async function prepareInvoiceFiles(formData: FormData): Promise<ParsedFiles> {
  const files: ParsedFiles = {};

  for (const [key, value] of formData.entries()) {
    if (typeof value !== 'string' && value.size > 0) {
      const buffer = await value.arrayBuffer();
      files[key] = {
        data: buffer,
        size: value.size,
        type: value.type,
        name: value.name,
      };
    }
  }

  return files;
}
