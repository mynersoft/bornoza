package com.example.feature.courses.student

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DownloadForOffline
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.OfflinePin
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlayCircleFilled
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import com.example.ui.theme.LocalIsDarkTheme
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.core.ui.CompactDownloadControl
import com.example.core.ui.CourseDownloadManagerCard
import com.example.core.ui.OfflineSyncBanner
import com.example.data.download.CourseDownloadSummary
import com.example.data.local.DownloadedContentEntity
import com.example.data.sync.OfflineSyncUiState
import com.example.domain.model.CourseDomainUtils
import com.example.domain.model.EnrollmentStatus
import com.example.domain.model.LessonSummary
import com.example.domain.model.ModuleWithLessons

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CourseDetailScreen(
    state: StudentCourseDetailUiState,
    syncState: OfflineSyncUiState = OfflineSyncUiState(),
    courseDownloads: List<DownloadedContentEntity> = emptyList(),
    courseDownloadSummary: CourseDownloadSummary = CourseDownloadSummary(),
    isStartingCheckout: Boolean = false,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onSyncNow: () -> Unit = onRefresh,
    onDownloadOffline: () -> Unit,
    onDownloadModuleOffline: (ModuleWithLessons) -> Unit = {},
    onDownloadLessonOffline: (LessonSummary) -> Unit = {},
    onPauseDownload: (String) -> Unit = {},
    onResumeDownload: (String) -> Unit = {},
    onDeleteCourseDownloads: () -> Unit = {},
    onDeleteLessonDownloads: (String) -> Unit = {},
    onOpenLesson: (String) -> Unit,
    onPurchaseCourse: (cusPhone: String) -> Unit = {}
) {
    var lockedLessonDialog by remember { mutableStateOf<LessonSummary?>(null) }
    var cusPhoneInput by remember(state.course?.id) { mutableStateOf("") }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = state.course?.title ?: "Course Details",
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        fontWeight = FontWeight.Bold
                    )
                },
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("student_course_detail_back")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    val isBusy = state.isLoading || state.isRefreshing
                    IconButton(
                        onClick = onRefresh,
                        enabled = !isBusy,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("student_course_detail_refresh")
                    ) {
                        if (isBusy) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh course")
                        }
                    }
                }
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            val course = state.course
            when {
                state.isLoading && course == null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            CircularProgressIndicator()
                            Text(
                                text = "Loading course syllabus...",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Fetching modules and lessons from database",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                course == null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text(state.error ?: "Course could not be loaded.")
                    }
                }

                else -> {
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 600.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        if (state.isLoading || state.isRefreshing || state.isDownloadingOffline) {
                            item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
                        }

                        if (!syncState.isOnline || syncState.pendingCount > 0 || syncState.isSyncing) {
                            item {
                                OfflineSyncBanner(
                                    syncState = syncState,
                                    onSyncNow = onSyncNow,
                                    cachedHint = "Offline lessons and progress remain saved locally."
                                )
                            }
                        }

                        item(key = "course_download_manager") {
                            CourseDownloadManagerCard(
                                summary = courseDownloadSummary,
                                downloads = courseDownloads,
                                isQueueing = state.isDownloadingOffline,
                                isOfflineAvailable = course.isOfflineAvailable,
                                onDownloadCourse = onDownloadOffline,
                                onPauseDownload = onPauseDownload,
                                onResumeDownload = onResumeDownload,
                                onDeleteCourseDownloads = onDeleteCourseDownloads
                            )
                        }

                        if (!state.message.isNullOrBlank()) {
                            item {
                                val isDark = LocalIsDarkTheme.current
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = state.message,
                                        color = if (isDark) Color(0xFF6EE7B7) else Color(0xFF065F46),
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }
                        }

                        if (!state.error.isNullOrBlank()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = state.error,
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }
                        }

                        // Course Hero Card
                        item(key = "course_hero") {
                            Card(
                                shape = RoundedCornerShape(20.dp),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column {
                                    if (course.thumbnailUrl.isNotBlank()) {
                                        AsyncImage(
                                            model = course.thumbnailUrl,
                                            contentDescription = course.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(190.dp)
                                        )
                                    }

                                    Column(
                                        modifier = Modifier.padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Row(
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            DetailChip(
                                                text = course.level.label,
                                                bg = MaterialTheme.colorScheme.primaryContainer,
                                                fg = MaterialTheme.colorScheme.onPrimaryContainer
                                            )
                                            DetailChip(
                                                text = "${course.durationDays} days",
                                                bg = MaterialTheme.colorScheme.secondaryContainer,
                                                fg = MaterialTheme.colorScheme.onSecondaryContainer
                                            )
                                            val isDark = LocalIsDarkTheme.current
                                            DetailChip(
                                                text = course.enrollmentStatus.label,
                                                bg = if (course.enrollmentStatus == EnrollmentStatus.COMPLETED) {
                                                    if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5)
                                                } else {
                                                    MaterialTheme.colorScheme.surfaceVariant
                                                },
                                                fg = if (course.enrollmentStatus == EnrollmentStatus.COMPLETED) {
                                                    if (isDark) Color(0xFF34D399) else Color(0xFF065F46)
                                                } else {
                                                    MaterialTheme.colorScheme.onSurfaceVariant
                                                }
                                            )
                                            if (course.isPremium && course.hasAccess) {
                                                DetailChip(
                                                    text = if (course.isPurchased) "Purchased" else "Unlocked",
                                                    bg = if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5),
                                                    fg = if (isDark) Color(0xFF34D399) else Color(0xFF065F46)
                                                )
                                            }
                                        }

                                        Text(
                                            text = course.title,
                                            style = MaterialTheme.typography.headlineSmall,
                                            fontWeight = FontWeight.ExtraBold
                                        )

                                        if (course.subtitle.isNotBlank()) {
                                            Text(
                                                text = course.subtitle,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = MaterialTheme.colorScheme.primary,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }

                                        if (course.description.isNotBlank()) {
                                            Text(
                                                text = course.description,
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }

                                        Text(
                                            text = "${course.totalModules} modules · ${course.totalLessons} lessons · ${course.completedLessons}/${course.totalLessons} completed (${course.completionPercentage}%)",
                                            style = MaterialTheme.typography.labelLarge,
                                            fontWeight = FontWeight.SemiBold
                                        )

                                        LinearProgressIndicator(
                                            progress = { (course.completionPercentage / 100f).coerceIn(0f, 1f) },
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(8.dp)
                                                .clip(RoundedCornerShape(4.dp))
                                        )

                                        val startLessonId = course.continueLessonId
                                            ?: state.modules.flatMap { it.lessons }.firstOrNull { !it.isLocked }?.id

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = { startLessonId?.let(onOpenLesson) },
                                                enabled = startLessonId != null,
                                                shape = RoundedCornerShape(14.dp),
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("course_start_continue_button")
                                            ) {
                                                Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                                                Spacer(Modifier.width(6.dp))
                                                Text(
                                                    text = when (course.enrollmentStatus) {
                                                        EnrollmentStatus.NOT_STARTED -> "Start Learning"
                                                        EnrollmentStatus.IN_PROGRESS -> "Continue Learning"
                                                        EnrollmentStatus.COMPLETED -> "Review Course"
                                                    },
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }

                                            OutlinedButton(
                                                onClick = onDownloadOffline,
                                                enabled = !state.isDownloadingOffline,
                                                shape = RoundedCornerShape(14.dp),
                                                modifier = Modifier
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("course_save_offline_button")
                                            ) {
                                                if (state.isDownloadingOffline) {
                                                    CircularProgressIndicator(
                                                        modifier = Modifier.size(18.dp),
                                                        strokeWidth = 2.dp
                                                    )
                                                } else {
                                                    Icon(
                                                        imageVector = if (course.isOfflineAvailable) {
                                                            Icons.Filled.OfflinePin
                                                        } else {
                                                            Icons.Filled.DownloadForOffline
                                                        },
                                                        contentDescription = "Save course offline",
                                                        modifier = Modifier.size(18.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if (course.isPremium && !course.hasAccess) {
                            item(key = "course_purchase_card") {
                                val priceLabel = CourseDomainUtils.formatCoursePrice(course.price)
                                Card(
                                    shape = RoundedCornerShape(18.dp),
                                    colors = CardDefaults.cardColors(
                                        containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f)
                                    ),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("course_purchase_card")
                                ) {
                                    Column(
                                        modifier = Modifier.padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "Unlock Full Premium Course",
                                                    style = MaterialTheme.typography.titleMedium,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    text = "Pay with bKash, Nagad, Rocket or Cards via SSLCOMMERZ",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            Surface(
                                                shape = RoundedCornerShape(10.dp),
                                                color = MaterialTheme.colorScheme.primary
                                            ) {
                                                Text(
                                                    text = priceLabel,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    color = MaterialTheme.colorScheme.onPrimary,
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                                )
                                            }
                                        }

                                        OutlinedTextField(
                                            value = cusPhoneInput,
                                            onValueChange = { raw ->
                                                cusPhoneInput = raw.filter { it.isDigit() || it == '+' }.take(16)
                                            },
                                            label = { Text("Mobile Number (Optional)") },
                                            placeholder = { Text("017XXXXXXXX") },
                                            singleLine = true,
                                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                            shape = RoundedCornerShape(12.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("course_purchase_phone_input")
                                        )

                                        Button(
                                            onClick = { onPurchaseCourse(cusPhoneInput) },
                                            enabled = !isStartingCheckout,
                                            shape = RoundedCornerShape(14.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .minimumInteractiveComponentSize()
                                                .testTag("course_purchase_sslcommerz_button")
                                        ) {
                                            if (isStartingCheckout) {
                                                CircularProgressIndicator(
                                                    modifier = Modifier.size(18.dp),
                                                    strokeWidth = 2.dp,
                                                    color = MaterialTheme.colorScheme.onPrimary
                                                )
                                                Spacer(Modifier.width(8.dp))
                                                Text("Opening SSLCOMMERZ...", fontWeight = FontWeight.Bold)
                                            } else {
                                                Icon(
                                                    imageVector = Icons.Filled.ShoppingCart,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                                Spacer(Modifier.width(8.dp))
                                                Text(
                                                    text = "Buy Now with SSLCOMMERZ · $priceLabel",
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Modules & Lessons Hierarchy
                        if (!state.isLoading && !state.isRefreshing && state.modules.isEmpty()) {
                            item(key = "empty_modules_notice") {
                                Card(
                                    shape = RoundedCornerShape(18.dp),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("course_empty_modules_card")
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(20.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "No published modules or lessons yet",
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = "Modules and lessons appear here once published in the admin console.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        OutlinedButton(
                                            onClick = onRefresh,
                                            shape = RoundedCornerShape(12.dp),
                                            modifier = Modifier.minimumInteractiveComponentSize()
                                        ) {
                                            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Refresh Syllabus", fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                }
                            }
                        } else {
                            items(state.modules, key = { it.id }) { mod ->
                                val moduleDownloads = remember(courseDownloads, mod.id) {
                                    courseDownloads.filter { it.moduleId == mod.id }
                                }
                                StudentModuleCard(
                                    module = mod,
                                    courseDownloads = moduleDownloads,
                                    onDownloadModule = { onDownloadModuleOffline(mod) },
                                    onDownloadLesson = onDownloadLessonOffline,
                                    onPauseDownload = onPauseDownload,
                                    onResumeDownload = onResumeDownload,
                                    onDeleteModuleDownloads = {
                                        mod.lessons.forEach { onDeleteLessonDownloads(it.id) }
                                    },
                                    onDeleteLessonDownloads = onDeleteLessonDownloads,
                                    onLessonClick = { lesson ->
                                        if (lesson.isLocked) {
                                            lockedLessonDialog = lesson
                                        } else {
                                            onOpenLesson(lesson.id)
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    lockedLessonDialog?.let { locked ->
        val coursePriceLabel = state.course?.let { CourseDomainUtils.formatCoursePrice(it.price) } ?: "৳499"
        AlertDialog(
            onDismissRequest = { lockedLessonDialog = null },
            title = { Text("Premium Lesson Locked", fontWeight = FontWeight.Bold) },
            text = {
                Text("\"${locked.title}\" is part of this premium course. Purchase the course via SSLCOMMERZ ($coursePriceLabel) to unlock all lessons.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        lockedLessonDialog = null
                        onPurchaseCourse(cusPhoneInput)
                    },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("locked_lesson_buy_button")
                ) {
                    Text("Buy Course · $coursePriceLabel")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { lockedLessonDialog = null },
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun StudentModuleCard(
    module: ModuleWithLessons,
    courseDownloads: List<DownloadedContentEntity> = emptyList(),
    onDownloadModule: () -> Unit = {},
    onDownloadLesson: (LessonSummary) -> Unit = {},
    onPauseDownload: (String) -> Unit = {},
    onResumeDownload: (String) -> Unit = {},
    onDeleteModuleDownloads: () -> Unit = {},
    onDeleteLessonDownloads: (String) -> Unit = {},
    onLessonClick: (LessonSummary) -> Unit
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("student_module_card_${module.id}")
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = MaterialTheme.colorScheme.primaryContainer
                ) {
                    Text(
                        text = "Module ${module.order}",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
                Text(
                    text = module.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f)
                )
                if (module.lessons.any { !it.isLocked }) {
                    CompactDownloadControl(
                        downloads = courseDownloads,
                        onDownload = onDownloadModule,
                        onPause = onPauseDownload,
                        onResume = onResumeDownload,
                        onDelete = onDeleteModuleDownloads,
                        tagPrefix = "module_${module.id}"
                    )
                }
            }

            if (module.description.isNotBlank()) {
                Text(
                    text = module.description,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (module.lessons.isEmpty()) {
                Text(
                    text = "No lessons published in this module yet.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                module.lessons.forEach { lesson ->
                    val lessonItems = remember(courseDownloads, lesson.id) {
                        courseDownloads.filter { it.lessonId == lesson.id }
                    }
                    StudentLessonListItem(
                        lesson = lesson,
                        downloads = lessonItems,
                        onDownloadLesson = { onDownloadLesson(lesson) },
                        onPauseDownload = onPauseDownload,
                        onResumeDownload = onResumeDownload,
                        onDeleteLessonDownloads = { onDeleteLessonDownloads(lesson.id) },
                        onClick = { onLessonClick(lesson) }
                    )
                }
            }
        }
    }
}

@Composable
private fun StudentLessonListItem(
    lesson: LessonSummary,
    downloads: List<DownloadedContentEntity> = emptyList(),
    onDownloadLesson: () -> Unit = {},
    onPauseDownload: (String) -> Unit = {},
    onResumeDownload: (String) -> Unit = {},
    onDeleteLessonDownloads: () -> Unit = {},
    onClick: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val isCompleted = lesson.progress?.isCompleted == true
    val progressPct = lesson.progress?.progressPercentage ?: 0

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (lesson.isLocked) {
            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.25f)
        } else {
            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
        },
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .testTag("student_lesson_row_${lesson.id}")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(
                        when {
                            lesson.isLocked -> if (isDark) Color(0xFF3E2B0D) else Color(0xFFFEF3C7)
                            isCompleted -> if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5)
                            else -> MaterialTheme.colorScheme.primaryContainer
                        }
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = when {
                        lesson.isLocked -> Icons.Filled.Lock
                        isCompleted -> Icons.Filled.CheckCircle
                        else -> Icons.Filled.PlayCircleFilled
                    },
                    contentDescription = when {
                        lesson.isLocked -> "Locked premium lesson"
                        isCompleted -> "Completed lesson"
                        else -> "Open lesson"
                    },
                    tint = when {
                        lesson.isLocked -> if (isDark) Color(0xFFFBBF24) else Color(0xFF92400E)
                        isCompleted -> if (isDark) Color(0xFF34D399) else Color(0xFF065F46)
                        else -> MaterialTheme.colorScheme.primary
                    },
                    modifier = Modifier.size(20.dp)
                )
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "${lesson.order}. ${lesson.title}",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        Icon(Icons.Filled.Schedule, contentDescription = null, modifier = Modifier.size(13.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            text = "${lesson.estimatedDurationMinutes}m",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Text(
                        text = if (lesson.isPremium) "Premium" else "Free",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = if (lesson.isPremium) {
                            if (isDark) Color(0xFFFBBF24) else Color(0xFF92400E)
                        } else {
                            if (isDark) Color(0xFF34D399) else Color(0xFF065F46)
                        }
                    )
                    if (!lesson.isLocked && progressPct in 1..99) {
                        Text(
                            text = "$progressPct% watched",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }

            if (!lesson.isLocked) {
                CompactDownloadControl(
                    downloads = downloads,
                    onDownload = onDownloadLesson,
                    onPause = onPauseDownload,
                    onResume = onResumeDownload,
                    onDelete = onDeleteLessonDownloads,
                    tagPrefix = "lesson_${lesson.id}"
                )
            }

            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun DetailChip(text: String, bg: Color, fg: Color) {
    Surface(shape = RoundedCornerShape(8.dp), color = bg) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )
    }
}
