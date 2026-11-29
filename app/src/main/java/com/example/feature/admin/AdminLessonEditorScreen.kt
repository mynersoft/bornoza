package com.example.feature.admin

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Audiotrack
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.VideoFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
fun AdminLessonEditorScreen(
    state: AdminCoursesUiState,
    vm: AdminCoursesViewModel
) {
    BackHandler { vm.closeLessonEditor() }

    val form = state.lessonForm
    if (state.loading && form == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }
    if (form == null) return

    val context = LocalContext.current

    // Zero-permission Android system pickers (Google Play compliant)
    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri?.let { vm.uploadLessonMedia(context.contentResolver, it, "pdf") }
    }
    val audioPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri?.let { vm.uploadLessonMedia(context.contentResolver, it, "audio") }
    }
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        uri?.let { vm.uploadLessonMedia(context.contentResolver, it, "image") }
    }
    val videoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        uri?.let { vm.uploadLessonMedia(context.contentResolver, it, "video") }
    }

    var showExternalLinkDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .widthIn(max = 600.dp)
            .fillMaxSize()
    ) {
        // Editor Header Bar
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 1.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(
                        onClick = { vm.closeLessonEditor() },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_lesson_editor_back_btn")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to syllabus")
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (form.id == null) "Create Lesson" else "Edit Day ${form.dayNumber} Lesson",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = if (state.lessonDirty) "Unsaved changes" else if (form.isPublished) "Published" else "Draft",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Button(
                        onClick = { vm.saveLesson() },
                        enabled = !state.saving && state.uploadingKind == null,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_lesson_save_btn")
                    ) {
                        Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(if (state.saving) "Saving..." else "Save")
                    }
                }

                ScrollableTabRow(
                    selectedTabIndex = state.lessonEditorTab,
                    edgePadding = 12.dp
                ) {
                    Tab(
                        selected = state.lessonEditorTab == 0,
                        onClick = { vm.setLessonEditorTab(0) },
                        text = { Text("Content & Media (${form.attachments.size})") },
                        modifier = Modifier.testTag("admin_lesson_tab_content")
                    )
                    Tab(
                        selected = state.lessonEditorTab == 1,
                        onClick = { vm.setLessonEditorTab(1) },
                        text = { Text("Vocabulary (${form.vocabularyItems.size})") },
                        modifier = Modifier.testTag("admin_lesson_tab_vocab")
                    )
                    Tab(
                        selected = state.lessonEditorTab == 2,
                        onClick = { vm.setLessonEditorTab(2) },
                        text = { Text("Grammar") },
                        modifier = Modifier.testTag("admin_lesson_tab_grammar")
                    )
                    Tab(
                        selected = state.lessonEditorTab == 3,
                        onClick = { vm.setLessonEditorTab(3) },
                        text = { Text("Quiz (${form.quizQuestions.size})") },
                        modifier = Modifier.testTag("admin_lesson_tab_quiz")
                    )
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (state.lessonEditorTab) {
                0 -> {
                    item {
                        LessonContentAndMediaSection(
                            form = form,
                            maxDays = state.selectedCourse?.course?.durationDays ?: 60,
                            uploadingKind = state.uploadingKind,
                            onUpdate = { block -> vm.updateLessonForm(block) },
                            onUploadPdf = { pdfPicker.launch(arrayOf("application/pdf")) },
                            onUploadVideo = {
                                videoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))
                            },
                            onUploadImage = {
                                imagePicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                            },
                            onUploadAudio = { audioPicker.launch(arrayOf("audio/*")) },
                            onAddExternalLink = { showExternalLinkDialog = true },
                            onOpenAttachment = { url ->
                                runCatching {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                }
                            },
                            onRemoveAttachment = { id -> vm.removeAttachment(id) }
                        )
                    }
                }
                1 -> {
                    item {
                        LessonVocabularySection(
                            items = form.vocabularyItems,
                            onAddWord = { vm.addVocabularyRow() },
                            onRemoveWord = { key -> vm.removeVocabularyRow(key) },
                            onUpdateWord = { key, updated ->
                                vm.updateLessonForm { f ->
                                    f.copy(vocabularyItems = f.vocabularyItems.map { if (it.key == key) updated else it })
                                }
                            }
                        )
                    }
                }
                2 -> {
                    item {
                        LessonGrammarSection(
                            grammar = form.grammarTopic,
                            onUpdateGrammar = { updated ->
                                vm.updateLessonForm { it.copy(grammarTopic = updated) }
                            },
                            onAddExample = { vm.addGrammarExample() },
                            onRemoveExample = { key -> vm.removeGrammarExample(key) }
                        )
                    }
                }
                3 -> {
                    item {
                        LessonQuizSection(
                            questions = form.quizQuestions,
                            onAddQuestion = { type -> vm.addQuizQuestion(type) },
                            onRemoveQuestion = { qid -> vm.removeQuizQuestion(qid) },
                            onUpdateQuestion = { qid, updated ->
                                vm.updateLessonForm { f ->
                                    f.copy(quizQuestions = f.quizQuestions.map { if (it.questionId == qid) updated else it })
                                }
                            }
                        )
                    }
                }
            }
        }
    }

    if (showExternalLinkDialog) {
        AddExternalMediaDialog(
            onDismiss = { showExternalLinkDialog = false },
            onAdd = { type, title, url ->
                vm.addExternalAttachment(type, title, url)
                showExternalLinkDialog = false
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LessonContentAndMediaSection(
    form: AdminCourseLessonDetail,
    maxDays: Int,
    uploadingKind: String?,
    onUpdate: ((AdminCourseLessonDetail) -> AdminCourseLessonDetail) -> Unit,
    onUploadPdf: () -> Unit,
    onUploadVideo: () -> Unit,
    onUploadImage: () -> Unit,
    onUploadAudio: () -> Unit,
    onAddExternalLink: () -> Unit,
    onOpenAttachment: (String) -> Unit,
    onRemoveAttachment: (String) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Lesson Metadata", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = form.title,
                    onValueChange = { v -> onUpdate { it.copy(title = v) } },
                    label = { Text("Lesson Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("admin_lesson_title_input")
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = form.dayNumber.toString(),
                        onValueChange = { v ->
                            val d = v.filter(Char::isDigit).toIntOrNull()?.coerceIn(1, maxDays) ?: 1
                            onUpdate { it.copy(dayNumber = d) }
                        },
                        label = { Text("Day (1-$maxDays)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = form.orderInDay.toString(),
                        onValueChange = { v ->
                            val o = v.filter(Char::isDigit).toIntOrNull()?.coerceAtLeast(1) ?: 1
                            onUpdate { it.copy(orderInDay = o) }
                        },
                        label = { Text("Order") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = form.estimatedMinutes.toString(),
                        onValueChange = { v ->
                            val m = v.filter(Char::isDigit).toIntOrNull()?.coerceIn(1, 240) ?: 15
                            onUpdate { it.copy(estimatedMinutes = m) }
                        },
                        label = { Text("Minutes") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                OutlinedTextField(
                    value = form.summary,
                    onValueChange = { v -> onUpdate { it.copy(summary = v) } },
                    label = { Text("Short Summary") },
                    maxLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Publish Lesson (Visible to Students)", style = MaterialTheme.typography.bodyMedium)
                    Switch(
                        checked = form.isPublished,
                        onCheckedChange = { pub -> onUpdate { it.copy(isPublished = pub) } },
                        modifier = Modifier.testTag("admin_lesson_publish_switch")
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Free Preview Lesson", style = MaterialTheme.typography.bodyMedium)
                    Switch(
                        checked = form.isFreePreview,
                        onCheckedChange = { fp -> onUpdate { it.copy(isFreePreview = fp) } }
                    )
                }
            }
        }

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Lesson Text Content", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = form.textContent,
                    onValueChange = { v -> onUpdate { it.copy(textContent = v) } },
                    label = { Text("Full Lesson Notes, Dialogues & Bangla Explanations") },
                    minLines = 6,
                    maxLines = 14,
                    modifier = Modifier.fillMaxWidth().testTag("admin_lesson_text_input")
                )
            }
        }

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Media & File Attachments (PDF, Video, Image, Audio)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = "Upload files directly or attach external https:// resources.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (uploadingKind != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Uploading ${uploadingKind.uppercase()}...",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    }
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = onUploadPdf,
                        enabled = uploadingKind == null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_upload_pdf_btn")
                    ) {
                        Icon(Icons.Filled.PictureAsPdf, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Upload PDF")
                    }
                    OutlinedButton(
                        onClick = onUploadVideo,
                        enabled = uploadingKind == null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_upload_video_btn")
                    ) {
                        Icon(Icons.Filled.VideoFile, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Upload Video")
                    }
                    OutlinedButton(
                        onClick = onUploadImage,
                        enabled = uploadingKind == null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_upload_image_btn")
                    ) {
                        Icon(Icons.Filled.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Upload Image")
                    }
                    OutlinedButton(
                        onClick = onUploadAudio,
                        enabled = uploadingKind == null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_upload_audio_btn")
                    ) {
                        Icon(Icons.Filled.Audiotrack, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Upload Audio")
                    }
                    OutlinedButton(
                        onClick = onAddExternalLink,
                        enabled = uploadingKind == null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_add_link_btn")
                    ) {
                        Icon(Icons.Filled.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Add URL")
                    }
                }

                if (form.attachments.isNotEmpty()) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                    form.attachments.forEach { att ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                StatusChip(
                                    text = att.type.uppercase(),
                                    fg = MaterialTheme.colorScheme.primary,
                                    bg = MaterialTheme.colorScheme.primaryContainer
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = att.title.ifBlank { att.url },
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = buildString {
                                            if (att.sizeBytes > 0) {
                                                val kb = (att.sizeBytes / 1024L).coerceAtLeast(1L)
                                                append(if (kb >= 1024) "${kb / 1024} MB · " else "$kb KB · ")
                                            }
                                            append(att.url)
                                        },
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                IconButton(
                                    onClick = { onOpenAttachment(att.url) },
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = "Open attachment")
                                }
                                IconButton(
                                    onClick = { onRemoveAttachment(att.attachmentId) },
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove attachment", tint = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LessonVocabularySection(
    items: List<AdminCourseVocabItem>,
    onAddWord: () -> Unit,
    onRemoveWord: (String) -> Unit,
    onUpdateWord: (String, AdminCourseVocabItem) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Lesson Vocabulary (${items.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            Button(onClick = onAddWord, modifier = Modifier.minimumInteractiveComponentSize()) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("Add Word")
            }
        }

        if (items.isEmpty()) {
            Text(
                text = "No vocabulary words added to this lesson yet.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        items.forEachIndexed { idx, item ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Word #${idx + 1}", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                        IconButton(onClick = { onRemoveWord(item.key) }) {
                            Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove word", tint = MaterialTheme.colorScheme.error)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = item.word,
                            onValueChange = { onUpdateWord(item.key, item.copy(word = it)) },
                            label = { Text("English Word *") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = item.meaningBn,
                            onValueChange = { onUpdateWord(item.key, item.copy(meaningBn = it)) },
                            label = { Text("Bangla Meaning *") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = item.pronunciation,
                            onValueChange = { onUpdateWord(item.key, item.copy(pronunciation = it)) },
                            label = { Text("IPA / Pronunciation") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = item.partOfSpeech,
                            onValueChange = { onUpdateWord(item.key, item.copy(partOfSpeech = it)) },
                            label = { Text("Part of Speech") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    OutlinedTextField(
                        value = item.exampleEn,
                        onValueChange = { onUpdateWord(item.key, item.copy(exampleEn = it)) },
                        label = { Text("Example Sentence (English)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = item.exampleBn,
                        onValueChange = { onUpdateWord(item.key, item.copy(exampleBn = it)) },
                        label = { Text("Example Meaning (Bangla)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

@Composable
private fun LessonGrammarSection(
    grammar: AdminCourseGrammarTopic,
    onUpdateGrammar: (AdminCourseGrammarTopic) -> Unit,
    onAddExample: () -> Unit,
    onRemoveExample: (String) -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Grammar Topic", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            OutlinedTextField(
                value = grammar.title,
                onValueChange = { onUpdateGrammar(grammar.copy(title = it)) },
                label = { Text("Grammar Title (e.g., Present Continuous)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = grammar.formula,
                onValueChange = { onUpdateGrammar(grammar.copy(formula = it)) },
                label = { Text("Sentence Formula (e.g., Subject + am/is/are + V-ing)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = grammar.explanation,
                onValueChange = { onUpdateGrammar(grammar.copy(explanation = it)) },
                label = { Text("Rule Explanation (Bangla & English)") },
                minLines = 3,
                maxLines = 8,
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Examples (${grammar.examples.size})", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                TextButton(onClick = onAddExample) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add Example")
                }
            }
            grammar.examples.forEach { ex ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        OutlinedTextField(
                            value = ex.en,
                            onValueChange = { v ->
                                onUpdateGrammar(
                                    grammar.copy(
                                        examples = grammar.examples.map { if (it.key == ex.key) it.copy(en = v) else it }
                                    )
                                )
                            },
                            label = { Text("English Example") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = ex.bn,
                            onValueChange = { v ->
                                onUpdateGrammar(
                                    grammar.copy(
                                        examples = grammar.examples.map { if (it.key == ex.key) it.copy(bn = v) else it }
                                    )
                                )
                            },
                            label = { Text("Bangla Translation") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    IconButton(onClick = { onRemoveExample(ex.key) }) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove example", tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LessonQuizSection(
    questions: List<AdminCourseQuizQuestion>,
    onAddQuestion: (String) -> Unit,
    onRemoveQuestion: (String) -> Unit,
    onUpdateQuestion: (String, AdminCourseQuizQuestion) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Quiz Questions (${questions.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Button(onClick = { onAddQuestion("mcq") }, modifier = Modifier.minimumInteractiveComponentSize()) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("Add MCQ")
            }
            OutlinedButton(onClick = { onAddQuestion("true_false") }, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("+ True / False")
            }
            OutlinedButton(onClick = { onAddQuestion("short_answer") }, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("+ Short Answer")
            }
        }

        questions.forEachIndexed { idx, q ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Question #${idx + 1} (${q.type.uppercase()})",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold
                        )
                        IconButton(onClick = { onRemoveQuestion(q.questionId) }) {
                            Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove question", tint = MaterialTheme.colorScheme.error)
                        }
                    }
                    OutlinedTextField(
                        value = q.prompt,
                        onValueChange = { onUpdateQuestion(q.questionId, q.copy(prompt = it)) },
                        label = { Text("Question Prompt *") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (q.type == "mcq") {
                        q.options.forEachIndexed { optIdx, opt ->
                            OutlinedTextField(
                                value = opt,
                                onValueChange = { newOpt ->
                                    val updatedOpts = q.options.mapIndexed { j, s -> if (j == optIdx) newOpt else s }
                                    onUpdateQuestion(q.questionId, q.copy(options = updatedOpts))
                                },
                                label = { Text("Option ${optIdx + 1}") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                    OutlinedTextField(
                        value = q.correctAnswer,
                        onValueChange = { onUpdateQuestion(q.questionId, q.copy(correctAnswer = it)) },
                        label = { Text("Correct Answer *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = q.explanationBn,
                        onValueChange = { onUpdateQuestion(q.questionId, q.copy(explanationBn = it)) },
                        label = { Text("Explanation in Bangla (optional)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

@Composable
private fun AddExternalMediaDialog(
    onDismiss: () -> Unit,
    onAdd: (String, String, String) -> Unit
) {
    var type by remember { mutableStateOf("pdf") }
    var title by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Attach External Media URL") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Type", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("pdf", "video", "image", "link").forEach { t ->
                        FilterChip(
                            selected = type == t,
                            onClick = { type = t },
                            label = { Text(t.uppercase()) }
                        )
                    }
                }
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title (e.g. Day 1 Worksheet PDF)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("HTTPS URL *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                enabled = url.trim().startsWith("http"),
                onClick = { onAdd(type, title, url) }
            ) {
                Text("Attach")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
