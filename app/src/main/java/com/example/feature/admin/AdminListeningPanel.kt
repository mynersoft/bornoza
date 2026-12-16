package com.example.feature.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.example.R
import com.example.feature.listening.ListeningVideoDraft
import com.example.feature.listening.ListeningVideoItem
import com.example.feature.listening.YouTubeUrlParser

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AdminListeningPanel(
    vm: AdminListeningViewModel,
    modifier: Modifier = Modifier
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var showEditor by remember { mutableStateOf(false) }
    var editingVideo by remember { mutableStateOf<ListeningVideoItem?>(null) }
    var pendingDelete by remember { mutableStateOf<ListeningVideoItem?>(null) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
            .testTag("admin_listening_panel"),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "header") {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow
                ),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.admin_listening_title),
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Total ${state.summary.total} • Published ${state.summary.published} • Draft ${state.summary.draft}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Button(
                            onClick = {
                                editingVideo = null
                                showEditor = true
                            },
                            modifier = Modifier.testTag("admin_listening_add_button")
                        ) {
                            Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.admin_listening_add))
                        }
                    }

                    OutlinedTextField(
                        value = state.searchQuery,
                        onValueChange = vm::onSearchChange,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("admin_listening_search_input"),
                        singleLine = true,
                        label = { Text(stringResource(R.string.admin_listening_search)) },
                        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                        trailingIcon = {
                            if (state.searchQuery.isNotEmpty()) {
                                IconButton(onClick = { vm.onSearchChange("") }) {
                                    Icon(
                                        imageVector = Icons.Filled.Close,
                                        contentDescription = stringResource(R.string.listening_search_clear_cd)
                                    )
                                }
                            }
                        },
                        shape = RoundedCornerShape(12.dp)
                    )

                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            "all" to R.string.admin_listening_status_all,
                            "published" to R.string.admin_listening_status_published,
                            "draft" to R.string.admin_listening_status_draft
                        ).forEach { (key, labelRes) ->
                            FilterChip(
                                selected = state.statusFilter == key,
                                onClick = { vm.onStatusFilterChange(key) },
                                label = { Text(stringResource(labelRes)) },
                                modifier = Modifier.testTag("admin_listening_filter_$key")
                            )
                        }
                    }
                }
            }
        }

        if (state.isLoading && state.videos.isEmpty()) {
            item(key = "loading") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 40.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator()
                }
            }
        } else if (state.videos.isEmpty()) {
            item(key = "empty") {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow
                    )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Headphones,
                            contentDescription = null,
                            modifier = Modifier.size(36.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = stringResource(R.string.admin_listening_empty),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        } else {
            items(state.videos, key = { it.id }) { video ->
                AdminListeningVideoCard(
                    video = video,
                    isBusy = state.busyVideoId == video.id,
                    onTogglePublish = { vm.togglePublish(video) },
                    onEdit = {
                        editingVideo = video
                        showEditor = true
                    },
                    onDelete = { pendingDelete = video }
                )
            }
        }

        item(key = "spacer") { Spacer(modifier = Modifier.height(24.dp)) }
    }

    if (showEditor) {
        AdminListeningEditorDialog(
            initial = editingVideo,
            isSaving = state.isSaving,
            onDismiss = { if (!state.isSaving) showEditor = false },
            onSave = { draft ->
                vm.saveVideo(
                    editingId = editingVideo?.id,
                    draft = draft,
                    onSaved = { showEditor = false }
                )
            }
        )
    }

    val toDelete = pendingDelete
    if (toDelete != null) {
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text(stringResource(R.string.admin_listening_delete_title)) },
            text = { Text(stringResource(R.string.admin_listening_delete_body, toDelete.title)) },
            confirmButton = {
                TextButton(
                    onClick = {
                        val id = toDelete.id
                        pendingDelete = null
                        vm.deleteVideo(id)
                    },
                    modifier = Modifier.testTag("admin_listening_confirm_delete")
                ) {
                    Text(
                        text = stringResource(R.string.admin_listening_delete),
                        color = MaterialTheme.colorScheme.error
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) {
                    Text(stringResource(R.string.admin_listening_cancel))
                }
            }
        )
    }
}

@Composable
private fun AdminListeningVideoCard(
    video: ListeningVideoItem,
    isBusy: Boolean,
    onTogglePublish: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("admin_listening_card_${video.id}"),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                AsyncImage(
                    model = video.thumbnailUrl,
                    contentDescription = stringResource(R.string.listening_thumbnail_cd, video.title),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .width(108.dp)
                        .aspectRatio(16f / 9f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MaterialTheme.colorScheme.surfaceContainerHighest)
                )

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        StatusChip(
                            text = if (video.isPublished) "Published" else "Draft",
                            published = video.isPublished
                        )
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = MaterialTheme.colorScheme.secondaryContainer
                        ) {
                            Text(
                                text = video.level,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                    Text(
                        text = video.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = buildString {
                            append(video.category)
                            if (video.durationLabel.isNotBlank()) {
                                append(" • ")
                                append(video.durationLabel)
                            }
                            append(" • #")
                            append(video.sortOrder)
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = onTogglePublish,
                    enabled = !isBusy,
                    modifier = Modifier.testTag("admin_listening_toggle_${video.id}")
                ) {
                    Icon(
                        imageVector = if (video.isPublished) {
                            Icons.Filled.VisibilityOff
                        } else {
                            Icons.Filled.Visibility
                        },
                        contentDescription = stringResource(
                            if (video.isPublished) R.string.admin_listening_hide_cd
                            else R.string.admin_listening_publish_cd
                        )
                    )
                }
                IconButton(
                    onClick = onEdit,
                    enabled = !isBusy,
                    modifier = Modifier.testTag("admin_listening_edit_${video.id}")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Edit,
                        contentDescription = stringResource(R.string.admin_listening_edit_cd)
                    )
                }
                IconButton(
                    onClick = onDelete,
                    enabled = !isBusy,
                    modifier = Modifier.testTag("admin_listening_delete_${video.id}")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Delete,
                        contentDescription = stringResource(R.string.admin_listening_delete_cd),
                        tint = MaterialTheme.colorScheme.error
                    )
                }
            }
        }
    }
}

@Composable
private fun StatusChip(text: String, published: Boolean) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = if (published) {
            MaterialTheme.colorScheme.tertiaryContainer
        } else {
            MaterialTheme.colorScheme.surfaceContainerHighest
        }
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = if (published) {
                MaterialTheme.colorScheme.onTertiaryContainer
            } else {
                MaterialTheme.colorScheme.onSurfaceVariant
            },
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AdminListeningEditorDialog(
    initial: ListeningVideoItem?,
    isSaving: Boolean,
    onDismiss: () -> Unit,
    onSave: (ListeningVideoDraft) -> Unit
) {
    var title by remember(initial) { mutableStateOf(initial?.title.orEmpty()) }
    var youtubeUrl by remember(initial) { mutableStateOf(initial?.youtubeUrl.orEmpty()) }
    var level by remember(initial) { mutableStateOf(initial?.level ?: "A2") }
    var category by remember(initial) { mutableStateOf(initial?.category ?: "Daily English") }
    var durationLabel by remember(initial) { mutableStateOf(initial?.durationLabel.orEmpty()) }
    var sortOrderText by remember(initial) { mutableStateOf((initial?.sortOrder ?: 0).toString()) }
    var description by remember(initial) { mutableStateOf(initial?.description.orEmpty()) }
    var banglaNote by remember(initial) { mutableStateOf(initial?.banglaNote.orEmpty()) }
    var transcript by remember(initial) { mutableStateOf(initial?.transcript.orEmpty()) }
    var isPublished by remember(initial) { mutableStateOf(initial?.isPublished ?: true) }

    val parsedId = remember(youtubeUrl) { YouTubeUrlParser.extractVideoId(youtubeUrl) }
    val previewThumb = remember(parsedId) { parsedId?.let { YouTubeUrlParser.thumbnailUrl(it) }.orEmpty() }
    val canSave = title.trim().length >= 2 && parsedId != null && !isSaving

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                stringResource(
                    if (initial == null) R.string.admin_listening_add
                    else R.string.admin_listening_edit
                )
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { if (it.length <= 160) title = it },
                    label = { Text(stringResource(R.string.admin_listening_field_title)) },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_listening_title_input")
                )

                OutlinedTextField(
                    value = youtubeUrl,
                    onValueChange = { if (it.length <= 500) youtubeUrl = it },
                    label = { Text(stringResource(R.string.admin_listening_field_url)) },
                    singleLine = true,
                    isError = youtubeUrl.isNotBlank() && parsedId == null,
                    supportingText = {
                        when {
                            parsedId != null -> Text(
                                stringResource(R.string.admin_listening_field_url_valid, parsedId)
                            )
                            youtubeUrl.isNotBlank() -> Text(
                                stringResource(R.string.admin_listening_field_url_invalid)
                            )
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_listening_url_input")
                )

                if (previewThumb.isNotBlank()) {
                    AsyncImage(
                        model = previewThumb,
                        contentDescription = stringResource(R.string.listening_thumbnail_cd, title),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(16f / 9f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.surfaceContainerHighest)
                    )
                }

                Text(
                    text = stringResource(R.string.admin_listening_field_level),
                    style = MaterialTheme.typography.labelLarge
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    YouTubeUrlParser.ALLOWED_LEVELS.forEach { option ->
                        FilterChip(
                            selected = level == option,
                            onClick = { level = option },
                            label = { Text(option) }
                        )
                    }
                }

                OutlinedTextField(
                    value = category,
                    onValueChange = { if (it.length <= 60) category = it },
                    label = { Text(stringResource(R.string.admin_listening_field_category)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = durationLabel,
                        onValueChange = { if (it.length <= 24) durationLabel = it },
                        label = { Text(stringResource(R.string.admin_listening_field_duration)) },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = sortOrderText,
                        onValueChange = { if (it.length <= 7) sortOrderText = it },
                        label = { Text(stringResource(R.string.admin_listening_field_order)) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }

                OutlinedTextField(
                    value = description,
                    onValueChange = { if (it.length <= 1500) description = it },
                    label = { Text(stringResource(R.string.admin_listening_field_description)) },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = banglaNote,
                    onValueChange = { if (it.length <= 1500) banglaNote = it },
                    label = { Text(stringResource(R.string.admin_listening_field_bangla)) },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = transcript,
                    onValueChange = { if (it.length <= 12000) transcript = it },
                    label = { Text(stringResource(R.string.admin_listening_field_transcript)) },
                    minLines = 2,
                    maxLines = 5,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = stringResource(R.string.admin_listening_field_publish),
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.weight(1f)
                    )
                    Switch(
                        checked = isPublished,
                        onCheckedChange = { isPublished = it },
                        modifier = Modifier.testTag("admin_listening_publish_switch")
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val parsedOrder = sortOrderText.trim().toIntOrNull()?.coerceIn(-1000, 100000) ?: 0
                    onSave(
                        ListeningVideoDraft(
                            title = title,
                            youtubeUrl = youtubeUrl,
                            level = level,
                            category = category,
                            durationLabel = durationLabel,
                            description = description,
                            banglaNote = banglaNote,
                            transcript = transcript,
                            sortOrder = parsedOrder,
                            isPublished = isPublished
                        )
                    )
                },
                enabled = canSave,
                modifier = Modifier.testTag("admin_listening_save_button")
            ) {
                Text(stringResource(R.string.admin_listening_save))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !isSaving) {
                Text(stringResource(R.string.admin_listening_cancel))
            }
        }
    )
}
