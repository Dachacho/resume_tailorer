import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react'
import { Alert } from './ui/alert'
import { Button } from './ui/button'
import { Spinner } from './ui/spinner'
import { compileLatex } from '../lib/api'
import { errorMessage } from '../lib/api-error'

interface PdfDiffViewerProps {
  sourceLatex: string | null
  tailoredLatex: string | null
}

type Status = 'loading' | 'ready' | 'error'

interface Documents {
  source: PDFDocumentProxy
  tailored: PDFDocumentProxy
}

const compiledCache = new Map<string, Promise<Blob>>()

function getCompiled(latex: string): Promise<Blob> {
  const cached = compiledCache.get(latex)
  if (cached) return cached

  const request = compileLatex(latex).catch((error: unknown) => {
    compiledCache.delete(latex)
    throw error
  })
  compiledCache.set(latex, request)
  return request
}

async function renderPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement
): Promise<boolean> {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return false

  if (pageNumber > doc.numPages) {
    canvas.width = 760
    canvas.height = 1000
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#8a8a8a'
    context.font = '18px ui-sans-serif, system-ui, sans-serif'
    context.fillText('No page here', 32, 56)
    return false
  }

  const page = await doc.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1.5 })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)

  await page.render({
    canvasContext: context,
    viewport,
  } as Parameters<typeof page.render>[0]).promise
  return true
}

function drawDiff(
  source: HTMLCanvasElement,
  tailored: HTMLCanvasElement,
  diff: HTMLCanvasElement
): number {
  const width = Math.min(source.width, tailored.width)
  const height = Math.min(source.height, tailored.height)
  const sourceData = source
    .getContext('2d', { willReadFrequently: true })
    ?.getImageData(0, 0, width, height).data
  const tailoredData = tailored
    .getContext('2d', { willReadFrequently: true })
    ?.getImageData(0, 0, width, height).data

  if (!sourceData || !tailoredData) return 0

  diff.width = width
  diff.height = height
  const diffContext = diff.getContext('2d')
  if (!diffContext) return 0

  const output = diffContext.createImageData(width, height)
  let changed = 0

  for (let index = 0; index < sourceData.length; index += 4) {
    const delta =
      Math.abs((sourceData[index] ?? 0) - (tailoredData[index] ?? 0)) +
      Math.abs(
        (sourceData[index + 1] ?? 0) - (tailoredData[index + 1] ?? 0)
      ) +
      Math.abs(
        (sourceData[index + 2] ?? 0) - (tailoredData[index + 2] ?? 0)
      )

    if (delta > 90) {
      output.data[index] = 239
      output.data[index + 1] = 68
      output.data[index + 2] = 68
      output.data[index + 3] = 190
      changed += 1
    }
  }

  diffContext.putImageData(output, 0, 0)
  return width * height === 0 ? 0 : (changed / (width * height)) * 100
}

function PagePanel({
  label,
  caption,
  canvasRef,
}: {
  label: string
  caption: string
  canvasRef: RefObject<HTMLCanvasElement | null>
}) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border border-line bg-canvas">
      <figcaption className="flex items-center justify-between gap-2 border-b border-line bg-surface px-2.5 py-1.5">
        <span className="text-[11.5px] font-medium text-ink">{label}</span>
        <span className="text-[10.5px] text-muted">{caption}</span>
      </figcaption>
      <div className="max-h-[70svh] overflow-auto p-2">
        <canvas
          ref={canvasRef}
          className="mx-auto block h-auto w-full max-w-[760px] bg-white shadow-[0_1px_3px_rgba(10,10,10,0.08)]"
        />
      </div>
    </figure>
  )
}

export function PdfDiffViewer({
  sourceLatex,
  tailoredLatex,
}: PdfDiffViewerProps) {
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const [docs, setDocs] = useState<Documents | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [diffRatio, setDiffRatio] = useState<number | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [tailoredUrl, setTailoredUrl] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const tailoredCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const diffCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const pageCount = Math.max(
    docs?.source.numPages ?? 1,
    docs?.tailored.numPages ?? 1
  )

  useEffect(() => {
    if (!sourceLatex || !tailoredLatex) return

    let cancelled = false

    async function load() {
      const [sourceBlob, tailoredBlob] = await Promise.all([
        getCompiled(sourceLatex as string),
        getCompiled(tailoredLatex as string),
      ])

      const pdfjs = await import('pdfjs-dist')
      const worker = await import(
        'pdfjs-dist/build/pdf.worker.min.mjs?url'
      )
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default

      const [sourceDoc, tailoredDoc] = await Promise.all([
        pdfjs.getDocument({
          data: new Uint8Array(await sourceBlob.arrayBuffer()),
        }).promise,
        pdfjs.getDocument({
          data: new Uint8Array(await tailoredBlob.arrayBuffer()),
        }).promise,
      ])

      if (cancelled) {
        const destroy = (doc: PDFDocumentProxy) =>
          (doc as unknown as { destroy?: () => Promise<void> }).destroy?.()
        void destroy(sourceDoc)
        void destroy(tailoredDoc)
        return
      }

      const nextSourceUrl = URL.createObjectURL(sourceBlob)
      const nextTailoredUrl = URL.createObjectURL(tailoredBlob)
      setSourceUrl(nextSourceUrl)
      setTailoredUrl(nextTailoredUrl)
      setDocs({ source: sourceDoc, tailored: tailoredDoc })
      setStatus('ready')
    }

    load().catch((loadError: unknown) => {
      if (cancelled) return
      setStatus('error')
      setError(
        errorMessage(
          loadError,
          'The PDF preview could not be compiled. Check the LaTeX and try again.'
        )
      )
    })

    return () => {
      cancelled = true
    }
  }, [sourceLatex, tailoredLatex, retryKey])

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl)
      if (tailoredUrl) URL.revokeObjectURL(tailoredUrl)
    }
  }, [sourceUrl, tailoredUrl])

  useEffect(() => {
    if (!docs) return
    const sourceCanvas = sourceCanvasRef.current
    const tailoredCanvas = tailoredCanvasRef.current
    const diffCanvas = diffCanvasRef.current
    if (!sourceCanvas || !tailoredCanvas || !diffCanvas) return

    let cancelled = false

    async function render() {
      await Promise.all([
        renderPage(docs!.source, pageNumber, sourceCanvas as HTMLCanvasElement),
        renderPage(
          docs!.tailored,
          pageNumber,
          tailoredCanvas as HTMLCanvasElement
        ),
      ])

      if (cancelled) return

      setDiffRatio(
        drawDiff(
          sourceCanvas as HTMLCanvasElement,
          tailoredCanvas as HTMLCanvasElement,
          diffCanvas as HTMLCanvasElement
        )
      )
    }

    render().catch(() => {
      if (!cancelled) setDiffRatio(null)
    })

    return () => {
      cancelled = true
    }
  }, [docs, pageNumber])

  function handleRetry() {
    if (sourceLatex) compiledCache.delete(sourceLatex)
    if (tailoredLatex) compiledCache.delete(tailoredLatex)
    setStatus('loading')
    setError(null)
    setDocs(null)
    setPageNumber(1)
    setRetryKey((value) => value + 1)
  }

  if (!sourceLatex || !tailoredLatex) {
    return (
      <div className="p-4">
        <Alert tone="error" title="PDF preview unavailable">
          Both the original and tailored LaTeX are needed to build a PDF
          comparison.
        </Alert>
      </div>
    )
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-6 py-12 text-center">
        <Spinner className="size-4" />
        <p className="text-[12.5px] text-muted">
          Compiling both PDFs… the first run may download LaTeX packages.
        </p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="p-4">
        <Alert tone="error" title="PDF preview unavailable">
          {error}
        </Alert>
        <Button variant="secondary" size="sm" className="mt-3" onClick={handleRetry}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((value) => Math.max(1, value - 1))}
            aria-label="Previous PDF page"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="min-w-[86px] text-center text-[11.5px] tabular-nums text-muted">
            Page {pageNumber} / {pageCount}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={pageNumber >= pageCount}
            onClick={() =>
              setPageNumber((value) => Math.min(pageCount, value + 1))
            }
            aria-label="Next PDF page"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
          {diffRatio !== null ? (
            <span className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
              {diffRatio.toFixed(1)}% pixels changed
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {sourceUrl ? (
            <a
              href={sourceUrl}
              download="resume-original.pdf"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Original PDF
            </a>
          ) : null}
          {tailoredUrl ? (
            <a
              href={tailoredUrl}
              download="resume-tailored.pdf"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Tailored PDF
            </a>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 bg-surface-2 p-3 lg:grid-cols-3">
        <PagePanel
          label="Original PDF"
          caption="before"
          canvasRef={sourceCanvasRef}
        />
        <PagePanel
          label="Tailored PDF"
          caption="after"
          canvasRef={tailoredCanvasRef}
        />
        <PagePanel
          label="Pixel diff"
          caption="red = changed"
          canvasRef={diffCanvasRef}
        />
      </div>
      <p className="border-t border-line px-3 py-2 text-[11px] leading-5 text-muted">
        Rendered locally with pdf.js from a Tectonic compile. The diff compares
        rasterized pages, so font and reflow changes show up as red pixels.
      </p>
    </div>
  )
}
