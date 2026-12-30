import * as FabricModule from "fabric";

const NS: any = FabricModule;

export const DENETRON_CUSTOM_FABRIC_PROPS = [
  "denetronMeta",
  "symbolId",
  "symbolName",
  "legendEmoji",
  "name",
] as const;

// Preserve Fabric v5 coordinate defaults (originX/originY = left/top) and custom metadata serialization in Fabric v7.
if (NS?.FabricObject?.ownDefaults) {
  NS.FabricObject.ownDefaults.originX = "left";
  NS.FabricObject.ownDefaults.originY = "top";
}

if (NS?.FabricObject) {
  const existing = Array.isArray(NS.FabricObject.customProperties)
    ? NS.FabricObject.customProperties
    : [];
  NS.FabricObject.customProperties = Array.from(
    new Set([...existing, ...DENETRON_CUSTOM_FABRIC_PROPS]),
  );
}

export const Fabric = NS;

export const FabricCtors = {
  Canvas: NS.Canvas,
  IText: NS.IText,
  Line: NS.Line,
  Rect: NS.Rect,
  Circle: NS.Circle,
  Polyline: NS.Polyline,
  Triangle: NS.Triangle,
  Group: NS.Group,
  ActiveSelection: NS.ActiveSelection,
  Image: NS.FabricImage ?? NS.Image,
};

type LoadedSvgResult = {
  objects: any[];
  options: Record<string, any>;
};

const normalizeLoadedSvgResult = (result: any): LoadedSvgResult => {
  if (!result) {
    return { objects: [], options: {} };
  }

  if (Array.isArray(result)) {
    return {
      objects: Array.isArray(result[0]) ? result[0].filter(Boolean) : [],
      options: result[1] ?? {},
    };
  }

  if (typeof result === "object") {
    return {
      objects: Array.isArray(result.objects) ? result.objects.filter(Boolean) : [],
      options: result.options ?? {},
    };
  }

  return { objects: [], options: {} };
};

export function isActiveSelectionCompat(obj: any): boolean {
  const type = typeof obj?.type === "string" ? obj.type.toLowerCase() : "";
  return type === "activeselection";
}

export function isGroupCompat(obj: any): boolean {
  const type = typeof obj?.type === "string" ? obj.type.toLowerCase() : "";
  return type === "group";
}

export function sendObjectToBackCompat(canvas: any, obj: any) {
  if (!obj) return;
  if (typeof canvas?.sendObjectToBack === "function") {
    canvas.sendObjectToBack(obj);
  } else if (typeof obj.sendToBack === "function") {
    obj.sendToBack();
  } else if (typeof canvas?.sendToBack === "function") {
    canvas.sendToBack(obj);
  }
}

export function bringObjectToFrontCompat(canvas: any, obj: any) {
  if (!obj) return;
  if (typeof canvas?.bringObjectToFront === "function") {
    canvas.bringObjectToFront(obj);
  } else if (typeof canvas?.bringToFront === "function") {
    canvas.bringToFront(obj);
  } else if (typeof obj.bringToFront === "function") {
    obj.bringToFront();
  }
}

export function setCanvasDimensionsCompat(
  canvas: { setDimensions?: (dimensions: { width: number; height: number }) => void; setWidth?: (width: number) => void; setHeight?: (height: number) => void } | null | undefined,
  width: number,
  height: number,
) {
  if (!canvas) return;
  if (typeof canvas.setDimensions === "function") {
    canvas.setDimensions({ width, height });
    return;
  }
  if (typeof canvas.setWidth === "function") canvas.setWidth(width);
  if (typeof canvas.setHeight === "function") canvas.setHeight(height);
}

export function getPointerCompat(canvas: any, nativeEvent: any): { x: number; y: number } {
  if (typeof canvas?.getScenePoint === "function") {
    const pt = canvas.getScenePoint(nativeEvent);
    return { x: Number(pt?.x ?? 0), y: Number(pt?.y ?? 0) };
  }
  if (typeof canvas?.getPointer === "function") {
    const pt = canvas.getPointer(nativeEvent);
    return { x: Number(pt?.x ?? 0), y: Number(pt?.y ?? 0) };
  }
  return { x: 0, y: 0 };
}

export function serializeCanvasCompat(
  canvas: any,
  extraProps: readonly string[] = DENETRON_CUSTOM_FABRIC_PROPS,
): Record<string, any> {
  if (typeof canvas?.toObject === "function") {
    return canvas.toObject([...extraProps]);
  }
  return canvas.toJSON([...extraProps]);
}

export async function loadCanvasFromJSONCompat(canvas: any, json: string | Record<string, any>): Promise<void> {
  if (!canvas || typeof canvas.loadFromJSON !== "function") return;
  const result = canvas.loadFromJSON(json);
  if (result && typeof result.then === "function") {
    await result;
  }
  if (typeof canvas.requestRenderAll === "function") {
    canvas.requestRenderAll();
  }
}

export function groupActiveSelectionCompat(canvas: any, active: any): any {
  if (!canvas || !active || !isActiveSelectionCompat(active)) return null;
  if (typeof active.toGroup === "function") {
    return active.toGroup();
  }
  const items = typeof active.getObjects === "function" ? active.getObjects().filter(Boolean) : [];
  if (items.length < 2 || !FabricCtors.Group) return null;

  canvas.discardActiveObject();
  items.forEach((item: any) => canvas.remove(item));
  const group = new FabricCtors.Group(items);
  canvas.add(group);
  canvas.setActiveObject(group);
  return group;
}

export function ungroupSelectionCompat(canvas: any, active: any): any {
  if (!canvas || !active || !isGroupCompat(active)) return null;
  if (typeof active.toActiveSelection === "function") {
    return active.toActiveSelection();
  }
  const items =
    typeof active.removeAll === "function"
      ? active.removeAll().filter(Boolean)
      : typeof active.getObjects === "function"
        ? active.getObjects().filter(Boolean)
        : [];
  if (!items.length) return null;

  canvas.remove(active);
  items.forEach((item: any) => canvas.add(item));
  if (FabricCtors.ActiveSelection) {
    const selection = new FabricCtors.ActiveSelection(items, { canvas });
    canvas.setActiveObject(selection);
    return selection;
  }
  return items;
}

const svgTextCache = new Map<string, string>();

export async function fetchSVGTextCompat(url: string): Promise<string> {
  if (!url || typeof url !== "string") {
    throw new Error("SVG URL geçersiz.");
  }

  const cached = svgTextCache.get(url);
  if (cached) return cached;

  const response = await fetch(url, {
    method: "GET",
    cache: "force-cache",
  });

  if (!response.ok) {
    throw new Error(`SVG yüklenemedi: ${response.status} ${response.statusText}`);
  }

  const text = await response.text();

  if (!text.includes("<svg")) {
    throw new Error("URL geçerli SVG içeriği döndürmedi.");
  }

  svgTextCache.set(url, text);
  return text;
}

/**
 * Fabric v7 Promise-tabanlı güvenli SVG string yükleyici.
 */
export async function loadSVGFromStringCompat(svg: string): Promise<LoadedSvgResult> {
  const fn = NS.loadSVGFromString;

  if (typeof fn !== "function") {
    throw new Error("Fabric loadSVGFromString fonksiyonuna erişilemedi.");
  }

  if (typeof svg !== "string" || !svg.trim()) {
    throw new Error("SVG içeriği boş veya geçersiz.");
  }

  const resolved = await fn.call(NS, svg);
  return normalizeLoadedSvgResult(resolved);
}

/**
 * Fabric SVG parser output'unu tek bir canvas objesine dönüştürür.
 */
export function groupSVGElementsCompat(objects: any[] = [], options: Record<string, any> = {}) {
  const cleanObjects = objects.filter(Boolean);

  if (cleanObjects.length === 0) {
    throw new Error("SVG parse edildi ancak Fabric objesi üretilemedi.");
  }

  if (cleanObjects.length === 1) {
    const onlyObject = cleanObjects[0];

    if (options && typeof onlyObject.set === "function") {
      onlyObject.set({
        ...options,
        originX: onlyObject.originX ?? "center",
        originY: onlyObject.originY ?? "center",
      });
    }

    return onlyObject;
  }

  const groupFn = NS?.util?.groupSVGElements;

  if (typeof groupFn === "function") {
    return groupFn(cleanObjects, {
      ...options,
      originX: "center",
      originY: "center",
    });
  }

  if (!FabricCtors.Group) {
    throw new Error("Fabric Group sınıfı kütüphanede bulunamadı.");
  }

  return new FabricCtors.Group(cleanObjects, {
    ...options,
    originX: "center",
    originY: "center",
  });
}

/**
 * Fabric v7 Promise-tabanlı görsel yükleme katmanı.
 */
export async function createImageFromURLCompat(src: string): Promise<any> {
  const imageClass = FabricCtors.Image;

  if (!imageClass || typeof imageClass.fromURL !== "function") {
    throw new Error("Fabric Image sınıfı kütüphanede bulunamadı.");
  }

  if (typeof src !== "string" || !src.trim()) {
    throw new Error("Görsel kaynağı boş veya geçersiz.");
  }

  const img = await imageClass.fromURL(src, { crossOrigin: "anonymous" });
  if (!img) {
    throw new Error("Fabric görsel nesnesini oluşturamadı.");
  }
  return img;
}
