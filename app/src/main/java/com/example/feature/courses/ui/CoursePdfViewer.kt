package com.example.feature.courses.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.local.CourseMediaFileCache
import com.example.data.local.OfflineCoreProvider
import com.example.domain.model.LessonContentBlock
import com.example.ui.theme.LocalIsDarkTheme
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.roundToInt

private data class RenderedPdfPage(
    val pageIndex: Int,
    val pageCount: Int,
    val bitmap: Bitmap,
    val aspectRatio: Float
)

private class InAppPdfRendererHandle(private val file: File) {
    private val mutex = Mutex()
    private val cache = object : LinkedHashMap<Int, RenderedPdfPage>(8, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Int, RenderedPdfPage>?): Boolean {
            return size > 6
        }
    }

    suspend fun getPageCount(): Int = withContext(Dispatchers.IO) {
        mutex.withLock {
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { it.pageCount.coerceAtLeast(0) }
            }
        }
    }

    suspend fun renderPage(pageIndex: Int, targetWidthPx: Int = 1680): RenderedPdfPage? =
        withContext(Dispatchers.IO) {
            mutex.withLock {
                cache[pageIndex]?.let { return@withLock it }
                ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                    PdfRenderer(pfd).use { renderer ->
                        val count = renderer.pageCount.coerceAtLeast(0)
                        if (count == 0) return@withLock null
                        val safeIndex = pageIndex.coerceIn(0, count - 1)
                        renderer.openPage(safeIndex).use { page ->
                            val safeW = page.width.coerceAtLeast(1)
                            val safeH = page.height.coerceAtLeast(1)
                            val aspect = safeW.toFloat() / safeH.toFloat()
                            val width = targetWidthPx.coerceIn(720, 1920)
                            val height = (width / aspect).roundToInt().coerceIn(320, 2800)
                            val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                            bmp.eraseColor(AndroidColor.WHITE)
                            page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            RenderedPdfPage(
                                pageIndex = safeIndex,
                                pageCount = count,
                                bitmap = bmp,
                                aspectRatio = aspect.coerceIn(0.45f, 2.2f)
                            ).also { cache[safeIndex] = it }
                        }
                    }
                }
            }
        }

    fun clear() {
        cache.clear()
    }
}

@Composable
fun CoursePdfBlockContent(
    lessonId: String,
    isPreview: Boolean,
    block: LessonContentBlock,
    onSaveToDevice: suspend (context: Context, cachedFile: File, title: String) -> String
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val isDark = LocalIsDarkTheme.current

    var pdfFile by remember(lessonId, block.id, block.url) {
        mutableStateOf(
            CourseMediaFileCache.getCachedPdfIfExists(
                context = context,
                lessonId = lessonId,
                blockId = block.id,
                url = block.url,
                publicId = block.publicId
            )
        )
    }
    var reloadNonce by remember(block.id) { mutableIntStateOf(0) }
    var isLoading by remember(block.id) { mutableStateOf(false) }
    var loadError by remember(block.id) { mutableStateOf<String?>(null) }
    var pageCount by remember(block.id) { mutableIntStateOf(0) }
    var currentPageIndex by remember(block.id) { mutableIntStateOf(0) }
    var currentPage by remember(block.id) { mutableStateOf<RenderedPdfPage?>(null) }
    var isReaderOpen by remember(block.id) { mutableStateOf(false) }
    var isDownloading by remember(block.id) { mutableStateOf(false) }

    val rendererHandle = remember(pdfFile) { pdfFile?.let(::InAppPdfRendererHandle) }

    DisposableEffect(rendererHandle) {
        onDispose { rendererHandle?.clear() }
    }

    LaunchedEffect(lessonId, block.id, block.url, block.publicId, isPreview, reloadNonce) {
        if (block.url.isBlank() && block.publicId.isBlank() && lessonId.isBlank()) {
            loadError = "No PDF document URL provided."
            return@LaunchedEffect
        }
        if (block.url.isNotBlank()) {
            val uid = runCatching { Firebase.auth.currentUser?.uid }.getOrNull() ?: "guest"
            val managedPath = OfflineCoreProvider.entryPointOrNull(context)
                ?.contentDownloadManager()
                ?.resolveLocalFilePath(uid, block.url)
            val managedFile = managedPath?.let(::File)?.takeIf { CourseMediaFileCache.isValidPdfFile(it) }
            if (managedFile != null) {
                pdfFile = managedFile
                loadError = null
                return@LaunchedEffect
            }
        }
        val existing = CourseMediaFileCache.getCachedPdfIfExists(
            context = context,
            lessonId = lessonId,
            blockId = block.id,
            url = block.url,
            publicId = block.publicId
        )
        if (existing != null) {
            pdfFile = existing
            loadError = null
            return@LaunchedEffect
        }
        isLoading = true
        loadError = null
        val res = runCatching {
            CourseMediaFileCache.downloadPdfForLessonBlock(
                context = context,
                lessonId = lessonId,
                blockId = block.id,
                url = block.url,
                publicId = block.publicId,
                title = block.title,
                isPreview = isPreview
            )
        }
        isLoading = false
        res.onSuccess { pdfFile = it }
            .onFailure { loadError = it.message ?: "Could not load PDF document." }
    }

    LaunchedEffect(rendererHandle, currentPageIndex) {
        val handle = rendererHandle ?: return@LaunchedEffect
        isLoading = true
        val renderRes = runCatching { handle.renderPage(currentPageIndex, targetWidthPx = 1560) }
        isLoading = false
        renderRes.onSuccess { rendered ->
            if (rendered == null) {
                pageCount = 0
                currentPage = null
                loadError = "This PDF document has no pages."
            } else {
                pageCount = rendered.pageCount
                currentPage = rendered
                loadError = null
            }
        }.onFailure { err ->
            loadError = err.message ?: "Unable to render PDF document."
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        // Inline reader container
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (isDark) Color(0xFF0F172A) else Color(0xFFE2E8F0),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("course_pdf_inline_container_${block.id}")
        ) {
            when {
                loadError != null -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.ErrorOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(32.dp)
                        )
                        Text(
                            text = loadError!!,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                            textAlign = TextAlign.Center
                        )
                        FilledTonalButton(
                            onClick = { reloadNonce += 1 },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("course_pdf_retry_button_${block.id}")
                        ) {
                            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Retry Loading PDF")
                        }
                    }
                }

                currentPage != null -> {
                    val rendered = currentPage!!
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(10.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White)
                            .clickable { isReaderOpen = true }
                            .testTag("course_pdf_open_reader_surface_${block.id}")
                    ) {
                        Image(
                            bitmap = rendered.bitmap.asImageBitmap(),
                            contentDescription = "${block.title.ifBlank { "PDF" }} page ${currentPageIndex + 1}",
                            contentScale = ContentScale.FillWidth,
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(rendered.aspectRatio)
                        )

                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color(0xCC0F172A),
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.ZoomIn,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = "Tap to Read & Zoom",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }
                }

                isLoading -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(240.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        CircularProgressIndicator()
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = "Loading PDF document...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        // Page navigation controls (when multi-page)
        if (pageCount > 1) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                OutlinedButton(
                    onClick = { if (currentPageIndex > 0) currentPageIndex -= 1 },
                    enabled = currentPageIndex > 0 && !isLoading,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("course_pdf_prev_page_${block.id}")
                ) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Prev")
                }

                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                ) {
                    Text(
                        text = "Page ${currentPageIndex + 1} of $pageCount",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }

                OutlinedButton(
                    onClick = { if (currentPageIndex < pageCount - 1) currentPageIndex += 1 },
                    enabled = currentPageIndex < pageCount - 1 && !isLoading,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("course_pdf_next_page_${block.id}")
                ) {
                    Text("Next")
                    Spacer(Modifier.width(4.dp))
                    Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(16.dp))
                }
            }
        }

        // Action row: Full-screen in-app reader + optional offline save
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (currentPage != null && rendererHandle != null) {
                Button(
                    onClick = { isReaderOpen = true },
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("course_pdf_read_fullscreen_${block.id}")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.MenuBook,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text("Open Reader ($pageCount ${if (pageCount == 1) "page" else "pages"})")
                }
            }

            if (block.isDownloadable && pdfFile != null) {
                OutlinedButton(
                    onClick = {
                        val file = pdfFile ?: return@OutlinedButton
                        if (!isDownloading) {
                            isDownloading = true
                            scope.launch {
                                val res = runCatching {
                                    onSaveToDevice(context, file, block.title.ifBlank { "lesson_document" })
                                }
                                isDownloading = false
                                val msg = res.fold(
                                    onSuccess = { "PDF saved ($it)" },
                                    onFailure = { "Save failed: ${it.message ?: "error"}" }
                                )
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    enabled = !isDownloading,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("course_pdf_download_${block.id}")
                ) {
                    Icon(Icons.Filled.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (isDownloading) "Saving..." else "Save PDF")
                }
            }
        }
    }

    if (isReaderOpen && rendererHandle != null && pageCount > 0) {
        InAppPdfReaderDialog(
            title = block.title.ifBlank { "Lesson PDF" },
            pageCount = pageCount,
            initialPage = currentPageIndex,
            rendererHandle = rendererHandle,
            onPageChanged = { currentPageIndex = it },
            onDismiss = { isReaderOpen = false }
        )
    }
}

@Composable
private fun InAppPdfReaderDialog(
    title: String,
    pageCount: Int,
    initialPage: Int,
    rendererHandle: InAppPdfRendererHandle,
    onPageChanged: (Int) -> Unit,
    onDismiss: () -> Unit
) {
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = initialPage.coerceIn(0, (pageCount - 1).coerceAtLeast(0)))
    val renderedPages = remember(rendererHandle) { mutableStateMapOf<Int, RenderedPdfPage>() }

    var zoomScale by remember { mutableFloatStateOf(1f) }
    var panOffset by remember { mutableStateOf(Offset.Zero) }

    val activePageIndex by remember {
        derivedStateOf { listState.firstVisibleItemIndex.coerceIn(0, (pageCount - 1).coerceAtLeast(0)) }
    }

    LaunchedEffect(activePageIndex) {
        onPageChanged(activePageIndex)
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = Color(0xFF0F172A)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .navigationBarsPadding()
            ) {
                // Top Reader Bar
                Surface(color = Color(0xFF1E293B)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("pdf_reader_close_button")
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = "Close PDF reader", tint = Color.White)
                        }

                        Icon(
                            imageVector = Icons.Filled.PictureAsPdf,
                            contentDescription = null,
                            tint = Color(0xFFFCA5A5),
                            modifier = Modifier.size(18.dp)
                        )

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = title,
                                color = Color.White,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "Page ${activePageIndex + 1} of $pageCount · ${(zoomScale * 100).roundToInt()}%",
                                color = Color(0xFF94A3B8),
                                style = MaterialTheme.typography.labelSmall
                            )
                        }

                        IconButton(
                            onClick = {
                                val next = (zoomScale - 0.35f).coerceAtLeast(1f)
                                zoomScale = next
                                if (next <= 1.02f) panOffset = Offset.Zero
                            },
                            enabled = zoomScale > 1.02f,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("pdf_reader_zoom_out")
                        ) {
                            Icon(
                                Icons.Filled.ZoomOut,
                                contentDescription = "Zoom out",
                                tint = if (zoomScale > 1.02f) Color.White else Color(0xFF475569)
                            )
                        }

                        TextButton(
                            onClick = {
                                zoomScale = 1f
                                panOffset = Offset.Zero
                            },
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Text(
                                text = "${(zoomScale * 100).roundToInt()}%",
                                color = Color(0xFF38BDF8),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        IconButton(
                            onClick = {
                                zoomScale = (zoomScale + 0.4f).coerceAtMost(3.2f)
                            },
                            enabled = zoomScale < 3.15f,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("pdf_reader_zoom_in")
                        ) {
                            Icon(
                                Icons.Filled.ZoomIn,
                                contentDescription = "Zoom in",
                                tint = if (zoomScale < 3.15f) Color.White else Color(0xFF475569)
                            )
                        }
                    }
                }

                // Scrollable & Pinch/Double-Tap Zoomable PDF Pages
                BoxWithConstraints(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(0.dp))
                        .pointerInput(Unit) {
                            detectTapGestures(
                                onDoubleTap = {
                                    if (zoomScale > 1.25f) {
                                        zoomScale = 1f
                                        panOffset = Offset.Zero
                                    } else {
                                        zoomScale = 2.0f
                                    }
                                }
                            )
                        }
                        .pointerInput(Unit) {
                            awaitEachGesture {
                                awaitFirstDown(requireUnconsumed = false)
                                do {
                                    val event = awaitPointerEvent()
                                    val pressedCount = event.changes.count { it.pressed }
                                    val zoomChange = event.calculateZoom()
                                    val panChange = event.calculatePan()

                                    if (pressedCount >= 2) {
                                        val nextZoom = (zoomScale * zoomChange).coerceIn(1f, 3.5f)
                                        zoomScale = nextZoom
                                        if (nextZoom <= 1.02f) {
                                            panOffset = Offset.Zero
                                        } else {
                                            val maxX = size.width * (nextZoom - 1f) / 2f
                                            val maxY = size.height * (nextZoom - 1f) / 2f
                                            panOffset = Offset(
                                                x = (panOffset.x + panChange.x).coerceIn(-maxX, maxX),
                                                y = (panOffset.y + panChange.y).coerceIn(-maxY, maxY)
                                            )
                                        }
                                        event.changes.forEach { it.consume() }
                                    } else if (zoomScale > 1.05f && panChange != Offset.Zero) {
                                        val maxX = size.width * (zoomScale - 1f) / 2f
                                        val maxY = size.height * (zoomScale - 1f) / 2f
                                        panOffset = Offset(
                                            x = (panOffset.x + panChange.x).coerceIn(-maxX, maxX),
                                            y = (panOffset.y + panChange.y).coerceIn(-maxY, maxY)
                                        )
                                        event.changes.forEach { it.consume() }
                                    }
                                } while (event.changes.any { it.pressed })
                            }
                        }
                ) {
                    LazyColumn(
                        state = listState,
                        userScrollEnabled = zoomScale <= 1.05f,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer(
                                scaleX = zoomScale,
                                scaleY = zoomScale,
                                translationX = panOffset.x,
                                translationY = panOffset.y
                            )
                    ) {
                        items(pageCount, key = { it }) { pageIdx ->
                            val cachedPage = renderedPages[pageIdx]
                            LaunchedEffect(pageIdx) {
                                if (renderedPages[pageIdx] == null) {
                                    rendererHandle.renderPage(pageIdx, targetWidthPx = 1760)?.let {
                                        renderedPages[pageIdx] = it
                                    }
                                }
                            }

                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = Color.White,
                                    shadowElevation = 4.dp,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    if (cachedPage != null) {
                                        Image(
                                            bitmap = cachedPage.bitmap.asImageBitmap(),
                                            contentDescription = "$title page ${pageIdx + 1}",
                                            contentScale = ContentScale.FillWidth,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .aspectRatio(cachedPage.aspectRatio)
                                        )
                                    } else {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .aspectRatio(0.707f),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            CircularProgressIndicator(color = Color(0xFF1E293B))
                                        }
                                    }
                                }

                                if (pageCount > 1) {
                                    Text(
                                        text = "Page ${pageIdx + 1} / $pageCount",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color(0xFF94A3B8),
                                        modifier = Modifier.align(Alignment.End)
                                    )
                                }
                            }
                        }
                    }
                }

                // Bottom Page Scrubber Bar (multi-page)
                if (pageCount > 1) {
                    Surface(color = Color(0xFF1E293B)) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Slider(
                                value = activePageIndex.toFloat(),
                                onValueChange = { target ->
                                    val targetIdx = target.roundToInt().coerceIn(0, pageCount - 1)
                                    if (targetIdx != activePageIndex) {
                                        scope.launch { listState.scrollToItem(targetIdx) }
                                    }
                                },
                                valueRange = 0f..(pageCount - 1).toFloat(),
                                colors = SliderDefaults.colors(
                                    thumbColor = Color(0xFF38BDF8),
                                    activeTrackColor = Color(0xFF38BDF8),
                                    inactiveTrackColor = Color(0xFF475569)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedButton(
                                    onClick = {
                                        val prev = (activePageIndex - 1).coerceAtLeast(0)
                                        scope.launch { listState.animateScrollToItem(prev) }
                                    },
                                    enabled = activePageIndex > 0,
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Text("Previous", color = Color.White)
                                }
                                Text(
                                    text = "Double-tap or pinch to zoom",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color(0xFF94A3B8)
                                )
                                Button(
                                    onClick = {
                                        val next = (activePageIndex + 1).coerceAtMost(pageCount - 1)
                                        scope.launch { listState.animateScrollToItem(next) }
                                    },
                                    enabled = activePageIndex < pageCount - 1,
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Text("Next")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
