"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchContentRef,
} from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import {
  ZOOM_MAX,
  ZOOM_MIN,
  clampZoom,
  receiptDisplayUrl,
  receiptDownloadUrl,
  receiptThumbUrl,
  type ReceiptImage,
} from "@/lib/receipt-image";
import { cn } from "@/lib/utils";

interface ReceiptViewerInnerProps {
  images: ReceiptImage[];
  initialIndex: number;
  onClose: () => void;
}

export function ReceiptViewerInner({
  images,
  initialIndex,
  onClose,
}: ReceiptViewerInnerProps) {
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(ZOOM_MIN);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [attempts, setAttempts] = useState<Record<string, number>>({});
  const scaleRef = useRef(ZOOM_MIN);
  const indexRef = useRef(initialIndex);
  const zoomRefs = useRef<(ReactZoomPanPinchContentRef | null)[]>([]);
  // Stable options: Embla re-inits (and jumps to startIndex) when opts change.
  // Swiping is disabled while the current image is zoomed in.
  const [opts] = useState(() => ({
    startIndex: initialIndex,
    watchDrag: () => scaleRef.current <= ZOOM_MIN,
  }));
  const multiple = images.length > 1;
  const current = images[index] ?? images[0];

  useEffect(() => {
    if (!api) {
      return;
    }
    const onSelect = () => {
      const next = api.selectedScrollSnap();
      const previous = indexRef.current;
      if (previous !== next) {
        void zoomRefs.current[previous]?.resetTransform(0);
      }
      indexRef.current = next;
      scaleRef.current = ZOOM_MIN;
      setIndex(next);
      setScale(ZOOM_MIN);
    };
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  const zoomIn = () => void zoomRefs.current[indexRef.current]?.zoomIn(0.5);
  const zoomOut = () => void zoomRefs.current[indexRef.current]?.zoomOut(0.5);
  const zoomReset = () =>
    void zoomRefs.current[indexRef.current]?.resetTransform();

  function onKeyDownCapture(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        // Handled here so the carousel's own arrow keys cannot slide while zoomed.
        event.preventDefault();
        event.stopPropagation();
        if (scaleRef.current <= ZOOM_MIN) {
          if (event.key === "ArrowLeft") {
            api?.scrollPrev();
          } else {
            api?.scrollNext();
          }
        }
        break;
      case "+":
      case "=":
        event.preventDefault();
        zoomIn();
        break;
      case "-":
        event.preventDefault();
        zoomOut();
        break;
      case "0":
        event.preventDefault();
        zoomReset();
        break;
    }
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col outline-none"
      onKeyDownCapture={onKeyDownCapture}
    >
      <div className="flex items-center gap-1 border-b border-white/10 px-3 py-2">
        <span className="mr-auto text-sm tabular-nums text-white/80">
          {index + 1} / {images.length}
        </span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={zoomOut}
          disabled={scale <= ZOOM_MIN}
          aria-label="Thu nhỏ"
        >
          <ZoomOut className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={zoomIn}
          disabled={scale >= ZOOM_MAX}
          aria-label="Phóng to"
        >
          <ZoomIn className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={zoomReset}
          disabled={scale <= ZOOM_MIN}
          aria-label="Về 100%"
        >
          <RotateCcw className="size-4" />
        </Button>
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
        >
          <a href={receiptDownloadUrl(current.url)} download>
            <Download className="size-4" />
            <span className="hidden sm:inline">Tải ảnh</span>
          </a>
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={onClose}
          aria-label="Đóng"
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1">
        <Carousel opts={opts} setApi={setApi} className="flex min-h-0 flex-1 [&>div]:h-full [&>div]:w-full">
          <CarouselContent className="ml-0 h-full">
            {images.map((image, slide) => {
              const attempt = attempts[image.publicId] ?? 0;
              return (
                <CarouselItem
                  key={image.publicId}
                  className="flex h-full items-center justify-center pl-0"
                >
                  {broken[image.publicId] ? (
                    <div className="flex flex-col items-center gap-3 text-sm text-white/80">
                      <span>Không tải được ảnh</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setBroken((map) => ({ ...map, [image.publicId]: false }));
                          setAttempts((map) => ({
                            ...map,
                            [image.publicId]: attempt + 1,
                          }));
                        }}
                      >
                        Thử lại
                      </Button>
                    </div>
                  ) : (
                    <TransformWrapper
                      ref={(ref) => {
                        zoomRefs.current[slide] = ref;
                      }}
                      minScale={ZOOM_MIN}
                      maxScale={ZOOM_MAX}
                      doubleClick={{ mode: "toggle", step: 1 }}
                      // At 1× the library would still start a pan and stop
                      // touchmove propagation, so the carousel never swipes.
                      panning={{ disabled: scale <= ZOOM_MIN }}
                      centerOnInit
                      onTransform={(_ref, state) => {
                        if (slide !== indexRef.current) {
                          return;
                        }
                        const next = clampZoom(state.scale);
                        scaleRef.current = next;
                        setScale(next);
                      }}
                    >
                      <TransformComponent
                        wrapperClass="!h-full !w-full"
                        contentClass="!h-full !w-full flex items-center justify-center"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          key={attempt}
                          src={receiptDisplayUrl(image.url)}
                          alt={`Ảnh hoá đơn ${slide + 1}`}
                          className="max-h-full max-w-full object-contain select-none"
                          draggable={false}
                          onError={() =>
                            setBroken((map) => ({ ...map, [image.publicId]: true }))
                          }
                        />
                      </TransformComponent>
                    </TransformWrapper>
                  )}
                </CarouselItem>
              );
            })}
          </CarouselContent>
        </Carousel>
        {multiple ? (
          <>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full opacity-80"
              onClick={() => api?.scrollPrev()}
              disabled={index === 0 || scale > ZOOM_MIN}
              aria-label="Ảnh trước"
            >
              <ChevronLeft className="size-5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full opacity-80"
              onClick={() => api?.scrollNext()}
              disabled={index === images.length - 1 || scale > ZOOM_MIN}
              aria-label="Ảnh sau"
            >
              <ChevronRight className="size-5" />
            </Button>
          </>
        ) : null}
      </div>

      {multiple ? (
        <div className="flex justify-center gap-2 border-t border-white/10 p-2">
          {images.map((image, slide) => (
            <button
              key={image.publicId}
              type="button"
              onClick={() => api?.scrollTo(slide)}
              className={cn(
                "size-12 overflow-hidden rounded-md opacity-60 transition hover:opacity-100",
                slide === index && "opacity-100 ring-2 ring-white",
              )}
              aria-label={`Xem ảnh ${slide + 1}`}
              aria-current={slide === index}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={receiptThumbUrl(image.url)}
                alt=""
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
