import { Controller } from "stimulus"

export default class extends Controller {
  static targets = [
    "dropZone", "fileInput", "fileInfo", "fileName", "fileSize", "pageCount", "originalSize",
    "platformTabs", "presetContainer", "customInputs", "customWidth", "customHeight", "customUnit", "customSizeDisplay",
    "selectionDisplay", "selectionDetail",
    "downloadBtn", "printBtn",
    "pageNav", "currentPage", "totalPages",
    "previewToggle", "originalToggleBtn", "resizedToggleBtn",
    "emptyState", "originalCanvas", "resizedCanvas",
    "processing", "processingText",
    "arrangePerPage", "arrangeInfo", "arrangeMargin",
    "customGridInputs", "customArrangeW", "customArrangeH",
    "savedSizesWrap", "savedSizes", "saveSizeName", "deleteSavedBtn"
  ]

  // Platform presets: { platform: [{ name, widthPt, heightPt, description }] }
  static PRESETS = {
    amazon: [
      { name: "Standard", widthPt: 288, heightPt: 432, description: '4 x 6 in' },
      { name: "Small", widthPt: 216, heightPt: 288, description: '3 x 4 in' }
    ],
    flipkart: [
      { name: "Standard", widthPt: 216, heightPt: 360, description: '3 x 5 in' },
      { name: "Thermal", widthPt: 288, heightPt: 432, description: '4 x 6 in' }
    ],
    meesho: [
      { name: "Standard", widthPt: 288, heightPt: 432, description: '4 x 6 in' },
      { name: "Compact", widthPt: 288, heightPt: 288, description: '4 x 4 in' }
    ],
    delhivery: [
      { name: "Standard", widthPt: 288, heightPt: 432, description: '4 x 6 in' }
    ],
    paper: [
      { name: "A4 Full Page", widthPt: 595, heightPt: 842, description: '210 x 297 mm' },
      { name: "A5 Half Page", widthPt: 420, heightPt: 595, description: '148 x 210 mm' }
    ]
  }

  // Brand colors for active state
  static BRAND_COLORS = {
    amazon:    { ring: 'ring-orange-500', bg: 'bg-orange-500', text: 'text-white' },
    flipkart:  { ring: 'ring-blue-500',   bg: 'bg-blue-500',   text: 'text-white' },
    meesho:    { ring: 'ring-pink-500',    bg: 'bg-pink-500',   text: 'text-white' },
    delhivery: { ring: 'ring-red-500',     bg: 'bg-red-500',    text: 'text-white' },
    paper:     { ring: 'ring-gray-500',    bg: 'bg-gray-500',   text: 'text-white' },
    custom:    { ring: 'ring-purple-500',  bg: 'bg-purple-500', text: 'text-white' }
  }

  connect() {
    this.pdfArrayBuffer = null
    this.pdfDoc = null        // PDF.js document for preview
    this.resizedPdfBytes = null
    this.resizedPdfDoc = null // PDF.js document for resized preview
    this._resizedLabelBytes = null // individual-label resize output (never arranged)
    this.currentPageNum = 1
    this.numPages = 0
    this.targetWidth = 0
    this.targetHeight = 0
    this.selectedPlatform = null
    this.showingResized = false
    this.labelsPerPage = null // null = no arrange mode selected

    // Show Amazon presets by default
    this.selectPlatform({ currentTarget: { dataset: { platform: 'amazon' } } })
  }

  // ── Drag & Drop ──────────────────────────────────────────────

  dragOver(event) {
    event.preventDefault()
    event.stopPropagation()
  }

  dragEnter(event) {
    event.preventDefault()
    this.dropZoneTarget.classList.add('border-indigo-500', 'bg-indigo-50')
    this.dropZoneTarget.classList.remove('border-gray-300')
  }

  dragLeave(event) {
    event.preventDefault()
    this.dropZoneTarget.classList.remove('border-indigo-500', 'bg-indigo-50')
    this.dropZoneTarget.classList.add('border-gray-300')
  }

  drop(event) {
    event.preventDefault()
    event.stopPropagation()
    this.dropZoneTarget.classList.remove('border-indigo-500', 'bg-indigo-50')
    this.dropZoneTarget.classList.add('border-gray-300')

    const files = [...event.dataTransfer.files].filter(f => f.type === 'application/pdf')
    if (files.length > 0) {
      this.loadFiles(files)
    }
  }

  triggerFileInput(event) {
    // Don't trigger if clicking the remove button
    if (event.target.closest('button[data-action*="clearFile"]')) return
    this.fileInputTarget.click()
  }

  handleFileSelect(event) {
    const files = [...event.target.files].filter(f => f.type === 'application/pdf')
    if (files.length > 0) this.loadFiles(files)
  }

  async loadFiles(files) {
    if (files.length === 1) {
      // Single file — load directly
      this.pdfArrayBuffer = await files[0].arrayBuffer()
      this.fileNameTarget.textContent = files[0].name
      this.fileSizeTarget.textContent = this.formatFileSize(files[0].size)
    } else {
      // Multiple files — merge into one PDF
      this.processingTarget.classList.remove('hidden')
      this.processingTextTarget.textContent = `Merging ${files.length} PDFs...`

      const { PDFDocument } = PDFLib
      const mergedDoc = await PDFDocument.create()
      let totalSize = 0

      for (let i = 0; i < files.length; i++) {
        this.processingTextTarget.textContent = `Merging file ${i + 1} of ${files.length}...`
        await this._yieldToUI()
        const bytes = await files[i].arrayBuffer()
        totalSize += bytes.byteLength
        const srcDoc = await PDFDocument.load(bytes)
        const pages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices())
        pages.forEach(p => mergedDoc.addPage(p))
      }

      this.processingTextTarget.textContent = 'Saving merged PDF...'
      await this._yieldToUI()
      const mergedBytes = await mergedDoc.save()
      // .buffer can be larger than actual data — slice to exact size
      this.pdfArrayBuffer = mergedBytes.slice(0).buffer

      this.fileNameTarget.textContent = `${files.length} files merged`
      this.fileSizeTarget.textContent = this.formatFileSize(totalSize)
      this.processingTarget.classList.add('hidden')
      this.processingTextTarget.textContent = 'Processing...'
    }

    this.fileInfoTarget.classList.remove('hidden')

    // Load with PDF.js for preview
    const loadingTask = pdfjsLib.getDocument({ data: this.pdfArrayBuffer.slice(0) })
    this.pdfDoc = await loadingTask.promise
    this.numPages = this.pdfDoc.numPages
    this.currentPageNum = 1

    this.pageCountTarget.textContent = `${this.numPages} page${this.numPages > 1 ? 's' : ''}`

    // Get original page size
    const page = await this.pdfDoc.getPage(1)
    const viewport = page.getViewport({ scale: 1 })
    this._origLabelWidth = viewport.width
    this._origLabelHeight = viewport.height
    const widthIn = (viewport.width / 72).toFixed(1)
    const heightIn = (viewport.height / 72).toFixed(1)
    this.originalSizeTarget.textContent = `${widthIn} x ${heightIn} in`

    // Show page nav if multi-page
    if (this.numPages > 1) {
      this.pageNavTarget.classList.remove('hidden')
      this.totalPagesTarget.textContent = this.numPages
    } else {
      this.pageNavTarget.classList.add('hidden')
    }

    // Reset resized state
    this.resizedPdfBytes = null
    this.resizedPdfDoc = null
    this._resizedLabelBytes = null
    this.showingResized = false
    this.downloadBtnTarget.disabled = true
    this.printBtnTarget.disabled = true
    this.previewToggleTarget.classList.add('hidden')
    this.resizedCanvasTarget.classList.add('hidden')

    // Render preview then auto-resize
    await this.renderOriginalPreview()
    this.autoResize()
    this.updateArrangeInfo()
  }

  clearFile(event) {
    event.stopPropagation()
    this.pdfArrayBuffer = null
    this.pdfDoc = null
    this.resizedPdfBytes = null
    this.resizedPdfDoc = null
    this._resizedLabelBytes = null
    this.numPages = 0
    this.currentPageNum = 1
    this.showingResized = false
    this._origLabelWidth = 0
    this._origLabelHeight = 0

    this.fileInfoTarget.classList.add('hidden')
    this.fileInputTarget.value = ''
    this.pageNavTarget.classList.add('hidden')
    this.previewToggleTarget.classList.add('hidden')
    this.originalCanvasTarget.classList.add('hidden')
    this.resizedCanvasTarget.classList.add('hidden')
    this.emptyStateTarget.classList.remove('hidden')

    this.downloadBtnTarget.disabled = true
    this.printBtnTarget.disabled = true
    this.arrangeInfoTarget.innerHTML = '<p class="text-xs text-gray-500">Select a layout to see arrangement info</p>'
  }

  // ── Platform / Size Selection ────────────────────────────────

  selectPlatform(event) {
    const platform = event.currentTarget.dataset.platform
    this.selectedPlatform = platform

    // Update tab active states
    this.platformTabsTarget.querySelectorAll('.platform-tab').forEach(btn => {
      const p = btn.dataset.platform
      const colors = this.constructor.BRAND_COLORS[p]
      if (p === platform) {
        btn.classList.add(colors.bg, colors.text, 'ring-2', colors.ring)
      } else {
        btn.classList.remove(...Object.values(this.constructor.BRAND_COLORS[p]), 'ring-2')
      }
    })

    if (platform === 'custom') {
      this.presetContainerTarget.innerHTML = ''
      this.customInputsTarget.classList.remove('hidden')
      this.refreshSavedSizesDropdown()
      this.updateCustomSize()
    } else {
      this.customInputsTarget.classList.add('hidden')
      this.renderPresets(platform)
    }
  }

  renderPresets(platform) {
    const presets = this.constructor.PRESETS[platform]
    if (!presets) return

    this.presetContainerTarget.innerHTML = presets.map((preset, i) => `
      <button data-action="click->label-resizer#selectPreset"
              data-width="${preset.widthPt}" data-height="${preset.heightPt}"
              data-preset-name="${preset.name}" data-preset-desc="${preset.description}"
              class="preset-btn w-full text-left p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all group">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-gray-800 group-hover:text-indigo-700">${preset.name}</span>
          <span class="text-xs text-gray-500">${preset.description}</span>
        </div>
        <div class="text-xs text-gray-400 mt-0.5">${preset.widthPt} x ${preset.heightPt} pt</div>
      </button>
    `).join('')

    // Auto-select the first preset
    const firstBtn = this.presetContainerTarget.querySelector('.preset-btn')
    if (firstBtn) {
      this.selectPreset({ currentTarget: firstBtn })
    }
  }

  selectPreset(event) {
    const btn = event.currentTarget
    this.targetWidth = parseInt(btn.dataset.width)
    this.targetHeight = parseInt(btn.dataset.height)

    // Update active state
    this.presetContainerTarget.querySelectorAll('.preset-btn').forEach(b => {
      b.classList.remove('border-indigo-500', 'bg-indigo-50', 'ring-1', 'ring-indigo-500')
      b.classList.add('border-gray-200')
    })
    btn.classList.add('border-indigo-500', 'bg-indigo-50', 'ring-1', 'ring-indigo-500')
    btn.classList.remove('border-gray-200')

    // Update selection display
    const name = btn.dataset.presetName
    const desc = btn.dataset.presetDesc
    const platformLabel = this.selectedPlatform.charAt(0).toUpperCase() + this.selectedPlatform.slice(1)
    this.selectionDisplayTarget.querySelector('p').textContent = `${platformLabel} - ${name}`
    this.selectionDetailTarget.textContent = `${desc} (${this.targetWidth} x ${this.targetHeight} pt)`

    this.autoResize()
  }

  updateCustomSize() {
    const width = parseFloat(this.customWidthTarget.value) || 0
    const height = parseFloat(this.customHeightTarget.value) || 0
    const unit = this.customUnitTarget.value

    if (unit === 'in') {
      this.targetWidth = Math.round(width * 72)
      this.targetHeight = Math.round(height * 72)
    } else if (unit === 'cm') {
      // 1cm = 28.3465pt
      this.targetWidth = Math.round(width * 28.3465)
      this.targetHeight = Math.round(height * 28.3465)
    } else {
      // mm to points: 1mm = 2.83465pt
      this.targetWidth = Math.round(width * 2.83465)
      this.targetHeight = Math.round(height * 2.83465)
    }

    this.customSizeDisplayTarget.textContent = `${this.targetWidth} x ${this.targetHeight} pt`

    // Update selection display
    this.selectionDisplayTarget.querySelector('p').textContent = 'Custom Size'
    this.selectionDetailTarget.textContent = `${width} x ${height} ${unit} (${this.targetWidth} x ${this.targetHeight} pt)`

    this.autoResize()
  }

  // ── Saved Custom Sizes (localStorage) ──────────────────────

  _getSavedSizes() {
    try {
      return JSON.parse(localStorage.getItem('savedLabelSizes') || '[]')
    } catch { return [] }
  }

  _setSavedSizes(sizes) {
    localStorage.setItem('savedLabelSizes', JSON.stringify(sizes))
  }

  refreshSavedSizesDropdown() {
    const sizes = this._getSavedSizes()
    const select = this.savedSizesTarget

    select.innerHTML = '<option value="">-- Select saved size --</option>'
    sizes.forEach((s, i) => {
      const opt = document.createElement('option')
      opt.value = i
      let label = `${s.name} (${s.width} x ${s.height} ${s.unit}`
      if (s.arrange) label += ` + ${s.arrange === 'custom' ? 'Custom' : s.arrange} arrange`
      label += ')'
      opt.textContent = label
      select.appendChild(opt)
    })

    if (sizes.length > 0) {
      this.savedSizesWrapTarget.classList.remove('hidden')
    } else {
      this.savedSizesWrapTarget.classList.add('hidden')
    }
    this.deleteSavedBtnTarget.classList.add('hidden')
  }

  saveCustomSize() {
    const name = this.saveSizeNameTarget.value.trim()
    if (!name) {
      this.saveSizeNameTarget.focus()
      return
    }

    const width = parseFloat(this.customWidthTarget.value) || 0
    const height = parseFloat(this.customHeightTarget.value) || 0
    const unit = this.customUnitTarget.value

    if (width <= 0 || height <= 0) return

    // Save arrange settings too
    const entry = { name, width, height, unit }
    if (this.labelsPerPage) {
      entry.arrange = this.labelsPerPage // 'auto', 2, 4, 6, or 'custom'
      entry.arrangeMargin = parseInt(this.arrangeMarginTarget.value) || 10
      if (this.labelsPerPage === 'custom') {
        entry.arrangeW = parseFloat(this.customArrangeWTarget.value) || 4
        entry.arrangeH = parseFloat(this.customArrangeHTarget.value) || 6
      }
    }

    const sizes = this._getSavedSizes()
    sizes.push(entry)
    this._setSavedSizes(sizes)

    this.saveSizeNameTarget.value = ''
    this.refreshSavedSizesDropdown()
  }

  loadSavedSize() {
    const idx = this.savedSizesTarget.value
    if (idx === '') {
      this.deleteSavedBtnTarget.classList.add('hidden')
      return
    }

    const sizes = this._getSavedSizes()
    const s = sizes[parseInt(idx)]
    if (!s) return

    // Load target size
    this.customWidthTarget.value = s.width
    this.customHeightTarget.value = s.height
    this.customUnitTarget.value = s.unit
    this.deleteSavedBtnTarget.classList.remove('hidden')
    this.updateCustomSize()

    // Load arrange settings
    if (s.arrange) {
      this.arrangeMarginTarget.value = s.arrangeMargin || 10

      if (s.arrange === 'custom') {
        this.customArrangeWTarget.value = s.arrangeW || 4
        this.customArrangeHTarget.value = s.arrangeH || 6
      }

      // Simulate clicking the matching arrange pill
      const countStr = String(s.arrange)
      const pill = this.arrangePerPageTarget.querySelector(`.arrange-pill[data-count="${countStr}"]`)
      if (pill) {
        this.selectArrangeCount({ currentTarget: pill })
      }
    }
  }

  deleteSavedSize() {
    const idx = this.savedSizesTarget.value
    if (idx === '') return

    const sizes = this._getSavedSizes()
    sizes.splice(parseInt(idx), 1)
    this._setSavedSizes(sizes)
    this.refreshSavedSizesDropdown()
  }

  // Auto-resize whenever a PDF is loaded and a size is selected
  autoResize() {
    if (this.pdfArrayBuffer && this.targetWidth > 0 && this.targetHeight > 0) {
      this.resizePdf()
    }
  }

  // ── Preview Rendering ────────────────────────────────────────

  async renderOriginalPreview() {
    if (!this.pdfDoc) return

    this.emptyStateTarget.classList.add('hidden')
    this.originalCanvasTarget.classList.remove('hidden')

    const page = await this.pdfDoc.getPage(this.currentPageNum)
    const viewport = page.getViewport({ scale: 1 })

    // Scale to fit preview area (max ~550px wide)
    const maxWidth = 550
    const maxHeight = 600
    const scaleW = maxWidth / viewport.width
    const scaleH = maxHeight / viewport.height
    const scale = Math.min(scaleW, scaleH, 2) // cap at 2x

    const dpr = window.devicePixelRatio || 1
    const hiResViewport = page.getViewport({ scale: scale * dpr })

    const canvas = this.originalCanvasTarget
    canvas.width = hiResViewport.width
    canvas.height = hiResViewport.height
    canvas.style.width = `${Math.round(hiResViewport.width / dpr)}px`
    canvas.style.height = `${Math.round(hiResViewport.height / dpr)}px`

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    await page.render({ canvasContext: ctx, viewport: hiResViewport }).promise

    this.currentPageTarget.textContent = this.currentPageNum
  }

  async renderResizedPreview() {
    if (!this.resizedPdfDoc) return

    this.resizedCanvasTarget.classList.remove('hidden')

    const page = await this.resizedPdfDoc.getPage(this.currentPageNum)
    const viewport = page.getViewport({ scale: 1 })

    const maxWidth = 550
    const maxHeight = 600
    const scaleW = maxWidth / viewport.width
    const scaleH = maxHeight / viewport.height
    const scale = Math.min(scaleW, scaleH, 2)

    const dpr = window.devicePixelRatio || 1
    const hiResViewport = page.getViewport({ scale: scale * dpr })

    const canvas = this.resizedCanvasTarget
    canvas.width = hiResViewport.width
    canvas.height = hiResViewport.height
    canvas.style.width = `${Math.round(hiResViewport.width / dpr)}px`
    canvas.style.height = `${Math.round(hiResViewport.height / dpr)}px`

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    await page.render({ canvasContext: ctx, viewport: hiResViewport }).promise
  }

  showOriginalPreview() {
    this.showingResized = false
    this.currentPageNum = 1
    this.originalCanvasTarget.classList.remove('hidden')
    this.resizedCanvasTarget.classList.add('hidden')
    this.originalToggleBtnTarget.classList.add('bg-white', 'shadow', 'text-gray-900')
    this.originalToggleBtnTarget.classList.remove('text-gray-500')
    this.resizedToggleBtnTarget.classList.remove('bg-white', 'shadow', 'text-gray-900')
    this.resizedToggleBtnTarget.classList.add('text-gray-500')
    this.totalPagesTarget.textContent = this.numPages
    this.renderOriginalPreview()
  }

  showResizedPreview() {
    this.showingResized = true
    this.currentPageNum = 1
    this.originalCanvasTarget.classList.add('hidden')
    this.resizedCanvasTarget.classList.remove('hidden')
    this.resizedToggleBtnTarget.classList.add('bg-white', 'shadow', 'text-gray-900')
    this.resizedToggleBtnTarget.classList.remove('text-gray-500')
    this.originalToggleBtnTarget.classList.remove('bg-white', 'shadow', 'text-gray-900')
    this.originalToggleBtnTarget.classList.add('text-gray-500')
    if (this.resizedPdfDoc) {
      this.totalPagesTarget.textContent = this.resizedPdfDoc.numPages
    }
    this.renderResizedPreview()
  }

  get activePageCount() {
    if (this.showingResized && this.resizedPdfDoc) {
      return this.resizedPdfDoc.numPages
    }
    return this.numPages
  }

  prevPage() {
    if (this.currentPageNum > 1) {
      this.currentPageNum--
      if (this.showingResized) {
        this.renderResizedPreview()
      } else {
        this.renderOriginalPreview()
      }
    }
  }

  nextPage() {
    if (this.currentPageNum < this.activePageCount) {
      this.currentPageNum++
      if (this.showingResized) {
        this.renderResizedPreview()
      } else {
        this.renderOriginalPreview()
      }
    }
  }

  // ── PDF Resize (pdf-lib) ─────────────────────────────────────

  // Yield to the event loop so the browser can repaint / stay responsive
  _yieldToUI() {
    return new Promise(resolve => setTimeout(resolve, 0))
  }

  async resizePdf() {
    if (!this.pdfArrayBuffer || this.targetWidth <= 0 || this.targetHeight <= 0) return

    this.processingTarget.classList.remove('hidden')
    this.processingTextTarget.textContent = 'Loading PDF...'

    try {
      const { PDFDocument } = PDFLib

      // Load source PDF
      const srcDoc = await PDFDocument.load(this.pdfArrayBuffer)
      const srcPages = srcDoc.getPages()
      const total = srcPages.length

      // Create new PDF
      const newDoc = await PDFDocument.create()

      // Embed ALL pages at once — this is the critical perf fix.
      // Embedding one-by-one re-parses shared resources 84 times.
      this.processingTextTarget.textContent = `Embedding ${total} pages...`
      await this._yieldToUI()
      const embeddedPages = await newDoc.embedPages(srcPages)

      for (let i = 0; i < total; i++) {
        const srcPage = srcPages[i]
        const { width: srcW, height: srcH } = srcPage.getSize()

        const newPage = newDoc.addPage([this.targetWidth, this.targetHeight])
        const embedded = embeddedPages[i]

        // Uniform scale to fit, centered
        const scaleX = this.targetWidth / srcW
        const scaleY = this.targetHeight / srcH
        const scale = Math.min(scaleX, scaleY)

        const scaledW = srcW * scale
        const scaledH = srcH * scale

        const x = (this.targetWidth - scaledW) / 2
        const y = (this.targetHeight - scaledH) / 2

        newPage.drawPage(embedded, { x, y, width: scaledW, height: scaledH })

        // Yield every 20 pages so the UI stays responsive
        if (i % 20 === 19) {
          this.processingTextTarget.textContent = `Resizing page ${i + 1} of ${total}...`
          await this._yieldToUI()
        }
      }

      this.processingTextTarget.textContent = 'Saving PDF...'
      await this._yieldToUI()
      const savedBytes = await newDoc.save()
      // slice to get clean ArrayBuffer-backed Uint8Array
      this.resizedPdfBytes = savedBytes.slice(0)
      this._resizedLabelBytes = this.resizedPdfBytes.slice(0) // clean copy for arrange

      // Load resized PDF into PDF.js for preview
      const loadingTask = pdfjsLib.getDocument({ data: this.resizedPdfBytes.slice(0) })
      this.resizedPdfDoc = await loadingTask.promise

      // Show preview toggle and switch to resized
      this.previewToggleTarget.classList.remove('hidden')
      this.downloadBtnTarget.disabled = false
      this.printBtnTarget.disabled = false
      this.showResizedPreview()
      this.updateArrangeInfo()

    } catch (error) {
      console.error('Resize error:', error)
      alert('Error resizing PDF: ' + error.message)
    } finally {
      this.processingTarget.classList.add('hidden')
      this.processingTextTarget.textContent = 'Processing...'
    }
  }

  // ── Arrange on Page ─────────────────────────────────────────

  selectArrangeCount(event) {
    const count = event.currentTarget.dataset.count

    if (count === 'auto') {
      this.labelsPerPage = 'auto'
    } else if (count === 'custom') {
      this.labelsPerPage = 'custom'
    } else {
      this.labelsPerPage = parseInt(count)
    }

    // Update pill active states
    this.arrangePerPageTarget.querySelectorAll('.arrange-pill').forEach(btn => {
      if (btn.dataset.count === count) {
        btn.classList.add('bg-indigo-600', 'text-white', 'border-indigo-600')
        btn.classList.remove('bg-gray-50', 'text-gray-700', 'border-gray-300')
      } else {
        btn.classList.remove('bg-indigo-600', 'text-white', 'border-indigo-600')
        btn.classList.add('bg-gray-50', 'text-gray-700', 'border-gray-300')
      }
    })

    // Show/hide custom grid inputs
    if (count === 'custom') {
      this.customGridInputsTarget.classList.remove('hidden')
    } else {
      this.customGridInputsTarget.classList.add('hidden')
    }

    this.updateArrangeInfo()

    // Auto-arrange when a PDF is loaded
    if (this.pdfArrayBuffer) {
      this.arrangePdf()
    }
  }

  customGridChanged() {
    this.updateArrangeInfo()
    if (this.pdfArrayBuffer && this.labelsPerPage === 'custom') {
      this.arrangePdf()
    }
  }

  marginChanged() {
    this.updateArrangeInfo()
    if (this.pdfArrayBuffer && this.labelsPerPage) {
      this.arrangePdf()
    }
  }

  updateArrangeInfo() {
    if (!this.labelsPerPage || !this.pdfArrayBuffer) {
      this.arrangeInfoTarget.innerHTML = '<p class="text-xs text-gray-500">Upload a PDF and select a layout</p>'
      return
    }

    // Use resized individual labels if available, otherwise original upload
    const srcBytes = this._resizedLabelBytes || this.pdfArrayBuffer
    const totalLabels = this.numPages

    const margin = parseInt(this.arrangeMarginTarget.value) || 10
    const { cols, rows } = this._calculateArrangeGrid(srcBytes, margin)
    const perPage = cols * rows
    const outputPages = Math.ceil(totalLabels / perPage)

    // Calculate actual label size after uniform scaling into each cell
    const gap = 4
    const availW = 595 - 2 * margin
    const availH = 842 - 2 * margin
    const cellW = (availW - (cols - 1) * gap) / cols
    const cellH = (availH - (rows - 1) * gap) / rows

    // Get source label dimensions
    let labelW, labelH
    if (this._resizedLabelBytes) {
      labelW = this.targetWidth || 288
      labelH = this.targetHeight || 432
    } else {
      labelW = this._origLabelWidth || 288
      labelH = this._origLabelHeight || 432
    }

    // Uniform scale: same logic as arrangePdf uses
    const scale = Math.min(cellW / labelW, cellH / labelH)
    const actualW = (labelW * scale / 72).toFixed(1)
    const actualH = (labelH * scale / 72).toFixed(1)

    this.arrangeInfoTarget.innerHTML = `
      <p class="text-xs font-medium text-indigo-700">${cols} x ${rows} grid — each label ${actualW} x ${actualH} in</p>
      <p class="text-xs text-gray-600 mt-0.5">${perPage} per page · ${totalLabels} labels → ${outputPages} page${outputPages > 1 ? 's' : ''}</p>
    `
  }

  _calculateArrangeGrid(srcBytes, margin) {
    const A4W = 595
    const A4H = 842
    const availW = A4W - 2 * margin
    const availH = A4H - 2 * margin

    // Get label dimensions
    let labelW, labelH
    if (this._resizedLabelBytes) {
      labelW = this.targetWidth || 288
      labelH = this.targetHeight || 432
    } else {
      labelW = this._origLabelWidth || 288
      labelH = this._origLabelHeight || 432
    }

    // Best natural fit: how many unscaled labels fit on A4 (both orientations)
    const cols1 = Math.max(1, Math.floor(availW / labelW))
    const rows1 = Math.max(1, Math.floor(availH / labelH))
    const fit1 = cols1 * rows1

    const cols2 = Math.max(1, Math.floor(availW / labelH))
    const rows2 = Math.max(1, Math.floor(availH / labelW))
    const fit2 = cols2 * rows2

    let autoGrid
    if (fit2 > fit1) {
      autoGrid = { cols: cols2, rows: rows2, rotated: true }
    } else {
      autoGrid = { cols: cols1, rows: rows1, rotated: false }
    }

    if (this.labelsPerPage === 'auto') {
      return autoGrid
    }

    // Custom: user specifies label size in inches, we calculate how many fit
    if (this.labelsPerPage === 'custom') {
      const cw = (parseFloat(this.customArrangeWTarget.value) || 4) * 72 // inches to pt
      const ch = (parseFloat(this.customArrangeHTarget.value) || 6) * 72
      const cols = Math.max(1, Math.floor(availW / cw))
      const rows = Math.max(1, Math.floor(availH / ch))
      return { cols, rows, rotated: false }
    }

    // Fixed counts (2/4/6): use the predefined grid as a minimum guarantee,
    // but if the natural fit packs MORE labels, use that instead.
    const gridMap = { 2: { cols: 1, rows: 2 }, 4: { cols: 2, rows: 2 }, 6: { cols: 2, rows: 3 } }
    const fixedGrid = gridMap[this.labelsPerPage] || { cols: 1, rows: 1 }
    const fixedCount = fixedGrid.cols * fixedGrid.rows
    const autoCount = autoGrid.cols * autoGrid.rows

    if (autoCount >= fixedCount) {
      return autoGrid
    }
    return { ...fixedGrid, rotated: false }
  }

  async arrangePdf() {
    // Always use resized individual labels or original upload — never a previous arrange output
    const srcBytes = this._resizedLabelBytes || this.pdfArrayBuffer
    if (!srcBytes || !this.labelsPerPage) return

    this.processingTarget.classList.remove('hidden')
    this.processingTextTarget.textContent = 'Loading PDF...'

    try {
      const { PDFDocument } = PDFLib
      const srcDoc = await PDFDocument.load(srcBytes)
      const srcPages = srcDoc.getPages()
      const totalLabels = srcPages.length

      // Get label dimensions from first page
      const firstPage = srcPages[0]
      let labelW = firstPage.getWidth()
      let labelH = firstPage.getHeight()

      // Store for info updates
      this._origLabelWidth = labelW
      this._origLabelHeight = labelH

      const margin = parseInt(this.arrangeMarginTarget.value) || 10
      const A4W = 595
      const A4H = 842
      const availW = A4W - 2 * margin
      const availH = A4H - 2 * margin

      const { cols, rows, rotated } = this._calculateArrangeGrid(srcBytes, margin)
      const perPage = cols * rows

      // If rotated mode, swap label dimensions for fitting
      if (rotated) {
        ;[labelW, labelH] = [labelH, labelW]
      }

      // Cell dimensions with gap
      const gap = 4 // small gap between cells
      const cellW = (availW - (cols - 1) * gap) / cols
      const cellH = (availH - (rows - 1) * gap) / rows

      const newDoc = await PDFDocument.create()

      // Embed all source pages at once for efficiency
      this.processingTextTarget.textContent = `Embedding ${totalLabels} labels...`
      await this._yieldToUI()
      const embeddedPages = await newDoc.embedPages(srcPages)

      const totalOutputPages = Math.ceil(totalLabels / perPage)
      let outputPageNum = 0

      for (let batchStart = 0; batchStart < totalLabels; batchStart += perPage) {
        const batchEnd = Math.min(batchStart + perPage, totalLabels)
        const newPage = newDoc.addPage([A4W, A4H])
        outputPageNum++

        for (let i = batchStart; i < batchEnd; i++) {
          const posInBatch = i - batchStart
          const col = posInBatch % cols
          const row = Math.floor(posInBatch / cols)

          const embedded = embeddedPages[i]
          const embW = rotated ? embedded.height : embedded.width
          const embH = rotated ? embedded.width : embedded.height

          // Uniform scale to fit cell
          const scaleX = cellW / embW
          const scaleY = cellH / embH
          const scale = Math.min(scaleX, scaleY)

          const scaledW = embW * scale
          const scaledH = embH * scale

          // Position: top-left origin in PDF is bottom-left, so we invert rows
          const cellX = margin + col * (cellW + gap)
          const cellY = A4H - margin - (row + 1) * cellH - row * gap // bottom of cell
          // Center label within cell
          const x = cellX + (cellW - scaledW) / 2
          const y = cellY + (cellH - scaledH) / 2

          if (rotated) {
            newPage.drawPage(embedded, {
              x: x + scaledW,
              y: y,
              width: scaledH,
              height: scaledW,
              rotate: PDFLib.degrees(90),
            })
          } else {
            newPage.drawPage(embedded, { x, y, width: scaledW, height: scaledH })
          }
        }

        // Yield after each output page so the UI stays responsive
        this.processingTextTarget.textContent = `Arranging page ${outputPageNum} of ${totalOutputPages}...`
        await this._yieldToUI()
      }

      this.processingTextTarget.textContent = 'Saving PDF...'
      await this._yieldToUI()
      const arrangedBytes = await newDoc.save()
      this.resizedPdfBytes = arrangedBytes.slice(0)

      // Load into PDF.js for preview
      const loadingTask = pdfjsLib.getDocument({ data: this.resizedPdfBytes.slice(0) })
      this.resizedPdfDoc = await loadingTask.promise

      // Update page counts for preview navigation
      const newNumPages = this.resizedPdfDoc.numPages
      this.currentPageNum = 1
      if (newNumPages > 1) {
        this.pageNavTarget.classList.remove('hidden')
        this.totalPagesTarget.textContent = newNumPages
      } else {
        this.pageNavTarget.classList.add('hidden')
      }

      // Show preview toggle and switch to resized
      this.previewToggleTarget.classList.remove('hidden')
      this.downloadBtnTarget.disabled = false
      this.printBtnTarget.disabled = false
      this.showResizedPreview()

    } catch (error) {
      console.error('Arrange error:', error)
      alert('Error arranging PDF: ' + error.message)
    } finally {
      this.processingTarget.classList.add('hidden')
      this.processingTextTarget.textContent = 'Processing...'
    }
  }

  // ── Download & Print ─────────────────────────────────────────

  downloadPdf() {
    if (!this.resizedPdfBytes) return

    const pageCount = this.resizedPdfDoc ? this.resizedPdfDoc.numPages : this.numPages
    const blob = new Blob([this.resizedPdfBytes], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shipping-label-${pageCount}-pages.pdf`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  printPdf() {
    if (!this.resizedPdfBytes) return

    const blob = new Blob([this.resizedPdfBytes], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const printWindow = window.open(url)
    if (printWindow) {
      printWindow.addEventListener('load', () => {
        printWindow.print()
      })
    }
  }

  // ── Utilities ────────────────────────────────────────────────

  formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / 1048576).toFixed(1) + ' MB'
  }
}
