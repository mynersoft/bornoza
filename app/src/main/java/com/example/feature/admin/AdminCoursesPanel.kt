package com.example.feature.admin

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Publish
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Unpublished
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

private val PublishedGreen = Color(0xFF15803D)
private val PublishedGreenBg = Color(0xFFDCFCE7)
private val DraftSlate = Color(0xFF475569)
private val DraftSlateBg = Color(0xFFE2E8F0)
private val AccentIndigo = Color(0xFF4338CA)
private val AccentIndigoBg = Color(0xFFE0E7FF)

@Composable
fun AdminCoursesPanel(
    state: AdminCoursesUiState,
    vm: AdminCoursesViewModel
) {
    when (state.mode) {
        AdminCoursesScreenMode.COURSES -> AdminCourseListView(state = state, vm = vm)
        AdminCoursesScreenMode.SYLLABUS -> AdminSyllabusView(state = state, vm = vm)
        AdminCoursesScreenMode.LESSON_EDITOR -> AdminLessonEditorScreen(state = state, vm = vm)
    }
}

@Composable
private fun AdminCourseListView(
    state: AdminCoursesUiState,
    vm: AdminCoursesViewModel
) {
    var editingCourse by remember { mutableStateOf<AdminCourseSummary?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }
    var confirmDeleteCourse by remember { mutableStateOf<AdminCourseSummary?>(null) }

    val publishedCourses = state.courses.count { it.isPublished }
    val totalLessons = state.courses.sumOf { it.lessonCount }

    LazyColumn(
        modifier = Modifier
            .widthIn(max = 600.dp)
            .fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CourseMetricPill("Courses", state.courses.size.toString(), MaterialTheme.colorScheme.primary, Modifier.weight(1f))
                CourseMetricPill("Published", publishedCourses.toString(), PublishedGreen, Modifier.weight(1f))
                CourseMetricPill("Lessons", totalLessons.toString(), AccentIndigo, Modifier.weight(1f))
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = state.searchQuery,
                    onValueChange = { vm.onSearchQueryChange(it) },
                    placeholder = { Text("Search courses...") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    trailingIcon = {
                        if (state.searchQuery.isNotBlank()) {
                            IconButton(
                                onClick = { vm.onSearchQueryChange("") },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Icon(Icons.Filled.Close, contentDescription = "Clear search")
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("admin_courses_search_input")
                )

                Button(
                    onClick = { showCreateDialog = true },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_create_course_button")
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("New")
                }
            }
        }

        if (state.loading && state.courses.isEmpty()) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 48.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator()
                }
            }
        } else if (state.courses.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.MenuBook,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(40.dp)
                        )
                        Text(
                            text = "No courses created yet",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Create your first 60-day course syllabus and add PDF, video, image, text, vocabulary, grammar & quiz lessons.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Button(
                            onClick = { showCreateDialog = true },
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Icon(Icons.Filled.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Create 60-Day Course")
                        }
                    }
                }
            }
        } else {
            items(state.courses, key = { it.id }) { course ->
                CourseSummaryCard(
                    course = course,
                    onOpenSyllabus = { vm.openCourseSyllabus(course.id) },
                    onEdit = { editingCourse = course },
                    onTogglePublish = { vm.toggleCoursePublish(course) },
                    onDelete = { confirmDeleteCourse = course }
                )
            }
        }
    }

    if (showCreateDialog) {
        CourseFormDialog(
            initial = null,
            saving = state.saving,
            onDismiss = { showCreateDialog = false },
            onSubmit = { title, subtitle, desc, level, days, coverUrl, premium, published ->
                vm.createOrUpdateCourse(
                    courseId = null,
                    title = title,
                    subtitle = subtitle,
                    description = desc,
                    level = level,
                    durationDays = days,
                    coverImageUrl = coverUrl,
                    isPremium = premium,
                    isPublished = published,
                    onDone = { showCreateDialog = false }
                )
            }
        )
    }

    editingCourse?.let { target ->
        CourseFormDialog(
            initial = target,
            saving = state.saving,
            onDismiss = { editingCourse = null },
            onSubmit = { title, subtitle, desc, level, days, coverUrl, premium, published ->
                vm.createOrUpdateCourse(
                    courseId = target.id,
                    title = title,
                    subtitle = subtitle,
                    description = desc,
                    level = level,
                    durationDays = days,
                    coverImageUrl = coverUrl,
                    isPremium = premium,
                    isPublished = published,
                    onDone = { editingCourse = null }
                )
            }
        )
    }

    confirmDeleteCourse?.let { c ->
        AlertDialog(
            onDismissRequest = { confirmDeleteCourse = null },
            title = { Text("Delete course?") },
            text = { Text("\"${c.title}\" and all ${c.lessonCount} lessons inside its syllabus will be removed.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        vm.deleteCourse(c.id)
                        confirmDeleteCourse = null
                    }
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteCourse = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun CourseMetricPill(label: String, value: String, color: Color, modifier: Modifier) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = color.copy(alpha = 0.08f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.22f)),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CourseSummaryCard(
    course: AdminCourseSummary,
    onOpenSyllabus: () -> Unit,
    onEdit: () -> Unit,
    onTogglePublish: () -> Unit,
    onDelete: () -> Unit
) {
    val progress = if (course.durationDays > 0) {
        (course.daysCovered.toFloat() / course.durationDays).coerceIn(0f, 1f)
    } else 0f

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("admin_course_card_${course.id}")
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        StatusChip(
                            text = if (course.isPublished) "Published" else "Draft",
                            fg = if (course.isPublished) PublishedGreen else DraftSlate,
                            bg = if (course.isPublished) PublishedGreenBg else DraftSlateBg
                        )
                        StatusChip(
                            text = course.level.replaceFirstChar { it.uppercase() },
                            fg = AccentIndigo,
                            bg = AccentIndigoBg
                        )
                        StatusChip(
                            text = "${course.durationDays} Days",
                            fg = MaterialTheme.colorScheme.primary,
                            bg = MaterialTheme.colorScheme.primaryContainer
                        )
                        if (course.isPremium) {
                            StatusChip("Premium", Color(0xFFB45309), Color(0xFFFEF3C7))
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = course.title,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    if (course.subtitle.isNotBlank()) {
                        Text(
                            text = course.subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Syllabus coverage: ${course.daysCovered}/${course.durationDays} days",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "${course.publishedLessonCount}/${course.lessonCount} lessons live · ${course.quizQuestionCount} quizzes",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                        .clip(RoundedCornerShape(999.dp))
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Button(
                    onClick = onOpenSyllabus,
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("admin_course_syllabus_btn_${course.id}")
                ) {
                    Icon(Icons.Filled.CalendarMonth, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("60-Day Syllabus", maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                OutlinedButton(
                    onClick = onTogglePublish,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_course_publish_btn_${course.id}")
                ) {
                    Icon(
                        imageVector = if (course.isPublished) Icons.Filled.Unpublished else Icons.Filled.Publish,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(if (course.isPublished) "Unpublish" else "Publish")
                }
                IconButton(
                    onClick = onEdit,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_course_edit_btn_${course.id}")
                ) {
                    Icon(Icons.Filled.Edit, contentDescription = "Edit course")
                }
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_course_delete_btn_${course.id}")
                ) {
                    Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete course", tint = MaterialTheme.colorScheme.error)
                }
            }
        }
    }
}

@Composable
private fun AdminSyllabusView(
    state: AdminCoursesUiState,
    vm: AdminCoursesViewModel
) {
    BackHandler { vm.closeSyllabus() }

    val detail = state.selectedCourse
    val course = detail?.course
    var confirmDeleteLesson by remember { mutableStateOf<AdminCourseLessonSummary?>(null) }

    val totalDays = (course?.durationDays ?: 60).coerceAtLeast(1)
    val weekCount = ((totalDays - 1) / 7) + 1
    val dayRange = if (state.selectedWeekFilter <= 0) {
        1..totalDays
    } else {
        val start = ((state.selectedWeekFilter - 1) * 7) + 1
        val end = minOf(totalDays, state.selectedWeekFilter * 7)
        start..end
    }
    val filteredLessons = detail?.lessons
        .orEmpty()
        .filter { it.dayNumber in dayRange }
        .sortedWith(compareBy({ it.dayNumber }, { it.orderInDay }))

    LazyColumn(
        modifier = Modifier
            .widthIn(max = 600.dp)
            .fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        IconButton(
                            onClick = { vm.closeSyllabus() },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("admin_syllabus_back_button")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to courses")
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = course?.title ?: "Course Syllabus",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${course?.daysCovered ?: 0}/$totalDays days configured · ${course?.publishedLessonCount ?: 0} published lessons",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = {
                                val cid = course?.id ?: return@Button
                                val defaultDay = if (dayRange.first > 0) dayRange.first else 1
                                vm.openNewLesson(cid, defaultDay)
                            },
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("admin_add_lesson_button")
                        ) {
                            Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Add Lesson")
                        }
                        OutlinedButton(
                            onClick = { vm.seed60DayOutline() },
                            enabled = !state.saving && course != null,
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("admin_seed_60_days_button")
                        ) {
                            Icon(Icons.Filled.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Generate ${totalDays}d", maxLines = 1)
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = state.selectedWeekFilter == 0,
                    onClick = { vm.setWeekFilter(0) },
                    label = { Text("All ($totalDays d)") },
                    modifier = Modifier.testTag("admin_syllabus_week_0")
                )
                for (w in 1..weekCount) {
                    val s = ((w - 1) * 7) + 1
                    val e = minOf(totalDays, w * 7)
                    FilterChip(
                        selected = state.selectedWeekFilter == w,
                        onClick = { vm.setWeekFilter(w) },
                        label = { Text("W$w ($s-$e)") },
                        modifier = Modifier.testTag("admin_syllabus_week_$w")
                    )
                }
            }
        }

        if (state.loading && detail == null) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 48.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator()
                }
            }
        } else if (filteredLessons.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "No lessons in this range yet",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Tap \"Add Lesson\" or \"Generate ${totalDays}d\" to scaffold the full $totalDays-day syllabus.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        } else {
            items(filteredLessons, key = { it.id }) { lesson ->
                SyllabusLessonCard(
                    lesson = lesson,
                    onEdit = { vm.openEditLesson(lesson.courseId, lesson.id) },
                    onTogglePublish = { vm.toggleLessonPublish(lesson.courseId, lesson) },
                    onDelete = { confirmDeleteLesson = lesson }
                )
            }
        }
    }

    confirmDeleteLesson?.let { target ->
        AlertDialog(
            onDismissRequest = { confirmDeleteLesson = null },
            title = { Text("Delete lesson?") },
            text = { Text("Day ${target.dayNumber}: \"${target.title}\" will be deleted.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        vm.deleteLesson(target.courseId, target.id)
                        confirmDeleteLesson = null
                    }
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteLesson = null }) { Text("Cancel") }
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SyllabusLessonCard(
    lesson: AdminCourseLessonSummary,
    onEdit: () -> Unit,
    onTogglePublish: () -> Unit,
    onDelete: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("admin_lesson_card_${lesson.id}")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.primaryContainer
                ) {
                    Text(
                        text = "Day ${lesson.dayNumber}",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = lesson.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${lesson.estimatedMinutes} min" + if (lesson.isFreePreview) " · Free Preview" else "",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                StatusChip(
                    text = if (lesson.isPublished) "Published" else "Draft",
                    fg = if (lesson.isPublished) PublishedGreen else DraftSlate,
                    bg = if (lesson.isPublished) PublishedGreenBg else DraftSlateBg
                )
            }

            if (lesson.summary.isNotBlank()) {
                Text(
                    text = lesson.summary,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (lesson.hasTextContent) StatusChip("Text", DraftSlate, DraftSlateBg)
                if (lesson.pdfCount > 0) StatusChip("${lesson.pdfCount} PDF", Color(0xFFB91C1C), Color(0xFFFEE2E2))
                if (lesson.videoCount > 0) StatusChip("${lesson.videoCount} Video", AccentIndigo, AccentIndigoBg)
                if (lesson.imageCount > 0) StatusChip("${lesson.imageCount} Image", Color(0xFF0E7490), Color(0xFFCFFAFE))
                if (lesson.vocabCount > 0) StatusChip("${lesson.vocabCount} Vocab", PublishedGreen, PublishedGreenBg)
                if (lesson.hasGrammar) StatusChip("Grammar", Color(0xFFB45309), Color(0xFFFEF3C7))
                if (lesson.quizCount > 0) StatusChip("${lesson.quizCount} Quiz", MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.primaryContainer)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Button(
                    onClick = onEdit,
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("admin_lesson_edit_btn_${lesson.id}")
                ) {
                    Icon(Icons.Filled.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Edit Lesson Content")
                }
                OutlinedButton(
                    onClick = onTogglePublish,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_lesson_publish_btn_${lesson.id}")
                ) {
                    Text(if (lesson.isPublished) "Unpublish" else "Publish")
                }
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete lesson", tint = MaterialTheme.colorScheme.error)
                }
            }
        }
    }
}

@Composable
private fun CourseFormDialog(
    initial: AdminCourseSummary?,
    saving: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (String, String, String, String, Int, String?, Boolean, Boolean) -> Unit
) {
    var title by remember(initial) { mutableStateOf(initial?.title ?: "") }
    var subtitle by remember(initial) { mutableStateOf(initial?.subtitle ?: "") }
    var description by remember(initial) { mutableStateOf(initial?.description ?: "") }
    var level by remember(initial) { mutableStateOf(initial?.level ?: "beginner") }
    var durationDaysText by remember(initial) { mutableStateOf((initial?.durationDays ?: 60).toString()) }
    var coverImageUrl by remember(initial) { mutableStateOf(initial?.coverImageUrl ?: "") }
    var isPremium by remember(initial) { mutableStateOf(initial?.isPremium ?: false) }
    var isPublished by remember(initial) { mutableStateOf(initial?.isPublished ?: false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Create New Course" else "Edit Course") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Course Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = subtitle,
                    onValueChange = { subtitle = it },
                    label = { Text("Subtitle") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Level", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("beginner", "intermediate", "advanced").forEach { lvl ->
                        FilterChip(
                            selected = level == lvl,
                            onClick = { level = lvl },
                            label = { Text(lvl.replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }
                OutlinedTextField(
                    value = durationDaysText,
                    onValueChange = { durationDaysText = it.filter(Char::isDigit).take(3) },
                    label = { Text("Syllabus Duration (Days, default 60)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = coverImageUrl,
                    onValueChange = { coverImageUrl = it },
                    label = { Text("Cover Image URL (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Premium Course", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = isPremium, onCheckedChange = { isPremium = it })
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Publish Course", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = isPublished, onCheckedChange = { isPublished = it })
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !saving && title.trim().length >= 2,
                onClick = {
                    val days = (durationDaysText.toIntOrNull() ?: 60).coerceIn(1, 365)
                    onSubmit(
                        title,
                        subtitle,
                        description,
                        level,
                        days,
                        coverImageUrl.ifBlank { null },
                        isPremium,
                        isPublished
                    )
                },
                modifier = Modifier.testTag("admin_course_save_dialog_btn")
            ) {
                Text(if (saving) "Saving..." else "Save Course")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
internal fun StatusChip(text: String, fg: Color, bg: Color) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = bg
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}
