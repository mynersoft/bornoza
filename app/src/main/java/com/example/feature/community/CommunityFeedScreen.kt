package com.example.feature.community

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Keyboard
import androidx.compose.material.icons.filled.ModeComment
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Spellcheck
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.ads.ReusableNativeAdCard
import com.example.core.network.NetworkMonitor
import com.example.core.network.api.CommunityCommentDto
import com.example.core.network.api.CommunityLeaderboardEntryDto
import com.example.core.network.api.CommunityPostDto
import com.example.core.network.api.CommunityProfileSummaryDto
import com.example.core.ui.BannerTone
import com.example.core.ui.StatusBanner
import com.example.core.ui.StudentAvatarImage
import com.example.feature.reading.ui.ClickableWordSentenceText
import com.example.feature.reading.ui.WordPopupSheet
import com.example.feature.writing.WritingMatchUtils
import com.example.ui.theme.LocalIsDarkTheme
import java.time.Duration
import java.time.Instant

@Composable
fun CommunityRoute(
    onOpenPublicProfile: (String) -> Unit,
    onBack: () -> Unit,
    vm: CommunityViewModel = viewModel()
) {
    val state by vm.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        vm.loadFeed(refresh = false, silent = state.posts.isNotEmpty())
        vm.loadLeaderboard(silent = state.leaderboardItems.isNotEmpty())
    }

    CommunityFeedScreen(
        state = state,
        onSelectTab = vm::selectTab,
        onRefresh = {
            if (state.selectedTab == CommunityTab.FEED) {
                vm.loadFeed(refresh = true)
            } else {
                vm.loadLeaderboard(silent = false)
            }
        },
        onLoadMore = vm::loadMorePosts,
        onComposerTextChange = vm::updateComposerText,
        onComposerLanguageChange = vm::selectComposerLanguage,
        onCheckWriting = vm::checkComposerWriting,
        onApplySuggestion = vm::applyComposerSuggestion,
        onApplyAll = vm::applyAllComposerCorrections,
        onPublishPost = vm::publishPost,
        onStartEdit = vm::startEditingPost,
        onCancelEdit = vm::cancelEditingPost,
        onEditDraftChange = vm::updateEditDraft,
        onSaveEdit = vm::saveEditedPost,
        onDeletePost = vm::deletePost,
        onToggleLike = vm::toggleLike,
        onOpenComments = vm::openComments,
        onCloseComments = vm::closeComments,
        onCommentDraftChange = vm::updateCommentDraft,
        onSendComment = vm::sendComment,
        onDeleteComment = vm::deleteComment,
        onWordTapped = vm::onWordTapped,
        onListenWord = vm::listenPopupWord,
        onSaveWord = vm::savePopupWordToVocabulary,
        onDismissWordPopup = vm::dismissWordPopup,
        onOpenPublicProfile = onOpenPublicProfile,
        onClearBanner = vm::clearBanner,
        onBack = onBack
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CommunityFeedScreen(
    state: CommunityUiState,
    onSelectTab: (CommunityTab) -> Unit,
    onRefresh: () -> Unit,
    onLoadMore: () -> Unit,
    onComposerTextChange: (String) -> Unit,
    onComposerLanguageChange: (String) -> Unit,
    onCheckWriting: () -> Unit,
    onApplySuggestion: (com.example.core.network.api.WritingMatchDto, String) -> Unit,
    onApplyAll: () -> Unit,
    onPublishPost: () -> Unit,
    onStartEdit: (CommunityPostDto) -> Unit,
    onCancelEdit: () -> Unit,
    onEditDraftChange: (String) -> Unit,
    onSaveEdit: () -> Unit,
    onDeletePost: (String) -> Unit,
    onToggleLike: (String) -> Unit,
    onOpenComments: (CommunityPostDto) -> Unit,
    onCloseComments: () -> Unit,
    onCommentDraftChange: (String) -> Unit,
    onSendComment: () -> Unit,
    onDeleteComment: (String) -> Unit,
    onWordTapped: (String) -> Unit,
    onListenWord: () -> Unit,
    onSaveWord: () -> Unit,
    onDismissWordPopup: () -> Unit,
    onOpenPublicProfile: (String) -> Unit,
    onClearBanner: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val isOnline by remember(context) {
        NetworkMonitor.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = NetworkMonitor.isDeviceOnline(context))
    var pendingDeletePostId by remember { mutableStateOf<String?>(null) }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Student Community", fontWeight = FontWeight.Bold)
                        Text(
                            text = "Tap any word to see Bangla meaning & save",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("community_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("community_refresh_button")
                    ) {
                        if (state.isRefreshing) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh community")
                        }
                    }
                }
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding(),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = 640.dp)
                    .fillMaxSize()
            ) {
                SingleChoiceSegmentedButtonRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                ) {
                    SegmentedButton(
                        selected = state.selectedTab == CommunityTab.FEED,
                        onClick = { onSelectTab(CommunityTab.FEED) },
                        shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                        icon = { Icon(Icons.Filled.Forum, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.testTag("community_tab_feed")
                    ) {
                        Text("Community Feed", fontWeight = FontWeight.SemiBold)
                    }
                    SegmentedButton(
                        selected = state.selectedTab == CommunityTab.LEADERBOARD,
                        onClick = { onSelectTab(CommunityTab.LEADERBOARD) },
                        shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                        icon = { Icon(Icons.Filled.EmojiEvents, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.testTag("community_tab_leaderboard")
                    ) {
                        Text("XP Leaderboard", fontWeight = FontWeight.SemiBold)
                    }
                }

                StatusBanner(
                    message = state.bannerMessage,
                    tone = if (state.bannerIsError) BannerTone.ERROR else BannerTone.SUCCESS,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)
                )

                if (state.selectedTab == CommunityTab.FEED) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        state.myProfile?.let { me ->
                            item(key = "my_xp_banner") {
                                MyXpSummaryCard(
                                    profile = me,
                                    onOpenPublicProfile = {
                                        me.username?.takeIf { it.isNotBlank() }?.let(onOpenPublicProfile)
                                    }
                                )
                            }
                        }

                        item(key = "composer") {
                            CommunityComposerCard(
                                state = state,
                                onTextChange = onComposerTextChange,
                                onLanguageChange = onComposerLanguageChange,
                                onCheckWriting = onCheckWriting,
                                onApplySuggestion = onApplySuggestion,
                                onApplyAll = onApplyAll,
                                onPublish = onPublishPost
                            )
                        }

                        if (state.isLoadingFeed && state.posts.isEmpty()) {
                            item {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 32.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator()
                                }
                            }
                        } else if (!state.feedError.isNullOrBlank() && state.posts.isEmpty()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = state.feedError,
                                            color = MaterialTheme.colorScheme.onErrorContainer
                                        )
                                        TextButton(onClick = onRefresh) {
                                            Text("Retry")
                                        }
                                    }
                                }
                            }
                        } else if (state.posts.isEmpty()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(24.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            Icons.Filled.Forum,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(34.dp)
                                        )
                                        Text("Be the first to write!", fontWeight = FontWeight.Bold)
                                        Text(
                                            text = "Write a short English update above to earn XP and get feedback.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        } else {
                            itemsIndexed(state.posts, key = { _, post -> post.id }) { index, post ->
                                CommunityPostCard(
                                    post = post,
                                    isEditing = state.editingPostId == post.id,
                                    editDraft = state.editDraft,
                                    isSavingEdit = state.isSavingEdit,
                                    onEditDraftChange = onEditDraftChange,
                                    onSaveEdit = onSaveEdit,
                                    onCancelEdit = onCancelEdit,
                                    onStartEdit = { onStartEdit(post) },
                                    onRequestDelete = { pendingDeletePostId = post.id },
                                    onToggleLike = { onToggleLike(post.id) },
                                    onOpenComments = { onOpenComments(post) },
                                    onWordTapped = onWordTapped,
                                    onOpenAuthorProfile = {
                                        post.author.username?.takeIf { it.isNotBlank() }?.let(onOpenPublicProfile)
                                    }
                                )
                                if (index == 2 && state.posts.size >= 3) {
                                    Spacer(Modifier.height(14.dp))
                                    ReusableNativeAdCard(
                                        isOnline = isOnline,
                                        showMedia = true,
                                        cardTestTag = "community_feed_native_ad"
                                    )
                                }
                            }

                            if (state.posts.size in 1..2) {
                                item(key = "community_feed_native_ad_footer") {
                                    ReusableNativeAdCard(
                                        isOnline = isOnline,
                                        showMedia = false,
                                        cardTestTag = "community_feed_native_ad"
                                    )
                                }
                            }

                            if (state.hasMore) {
                                item(key = "load_more") {
                                    OutlinedButton(
                                        onClick = onLoadMore,
                                        enabled = !state.isLoadingMore,
                                        shape = RoundedCornerShape(14.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .minimumInteractiveComponentSize()
                                            .testTag("community_load_more_button")
                                    ) {
                                        if (state.isLoadingMore) {
                                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                            Spacer(Modifier.width(8.dp))
                                        }
                                        Text(if (state.isLoadingMore) "Loading more..." else "Load More Posts")
                                    }
                                }
                            }
                        }

                        item { Spacer(Modifier.height(16.dp)) }
                    }
                } else {
                    LeaderboardTabContent(
                        state = state,
                        onRefresh = onRefresh,
                        onOpenPublicProfile = onOpenPublicProfile
                    )
                }
            }
        }
    }

    if (pendingDeletePostId != null) {
        val targetId = pendingDeletePostId!!
        AlertDialog(
            onDismissRequest = { pendingDeletePostId = null },
            title = { Text("Delete Post?") },
            text = { Text("This removes your post and its comments from the community feed.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        pendingDeletePostId = null
                        onDeletePost(targetId)
                    }
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeletePostId = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (state.activeCommentsPost != null) {
        CommunityCommentsBottomSheet(
            post = state.activeCommentsPost,
            comments = state.comments,
            isLoading = state.isLoadingComments,
            isSending = state.isSendingComment,
            draft = state.commentDraft,
            error = state.commentsError,
            onDraftChange = onCommentDraftChange,
            onSend = onSendComment,
            onDeleteComment = onDeleteComment,
            onOpenAuthorProfile = { username ->
                onCloseComments()
                onOpenPublicProfile(username)
            },
            onDismiss = onCloseComments
        )
    }

    WordPopupSheet(
        state = state.wordPopup,
        onListenWord = onListenWord,
        onSaveToVocabulary = onSaveWord,
        onDismiss = onDismissWordPopup
    )
}

@Composable
private fun MyXpSummaryCard(
    profile: CommunityProfileSummaryDto,
    onOpenPublicProfile: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val lvl = profile.communityLevel
    val progress = (lvl.progressPercent / 100f).coerceIn(0f, 1f)
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = Color.Transparent,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable(enabled = !profile.username.isNullOrBlank(), onClick = onOpenPublicProfile)
            .testTag("community_my_xp_card")
    ) {
        Column(
            modifier = Modifier
                .background(
                    Brush.linearGradient(
                        if (isDark) listOf(Color(0xFF0F2B22), Color(0xFF1E293B))
                        else listOf(Color(0xFF065F46), Color(0xFF0F766E))
                    )
                )
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    StudentAvatarImage(
                        photoUrl = profile.photoUrl,
                        contentDescription = "${profile.name} avatar",
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                    )
                    Column {
                        Text(
                            text = profile.name,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (!profile.username.isNullOrBlank()) "@${profile.username} · Lv.${lvl.level} ${lvl.title}"
                            else "Lv.${lvl.level} ${lvl.title}",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White.copy(alpha = 0.85f)
                        )
                    }
                }
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFFFEF3C7)
                ) {
                    Text(
                        text = "${profile.communityXp} XP",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF92400E),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }

            LinearProgressIndicator(
                progress = { progress },
                color = Color(0xFFFCD34D),
                trackColor = Color.White.copy(alpha = 0.25f),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(4.dp))
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "${profile.communityStats.postsCount} Posts · ${profile.communityStats.commentsCount} Comments · ${profile.communityStats.likesReceivedCount} Likes",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.85f)
                )
                if (!profile.username.isNullOrBlank()) {
                    Text(
                        text = "View Profile →",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFA7F3D0)
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CommunityComposerCard(
    state: CommunityUiState,
    onTextChange: (String) -> Unit,
    onLanguageChange: (String) -> Unit,
    onCheckWriting: () -> Unit,
    onApplySuggestion: (com.example.core.network.api.WritingMatchDto, String) -> Unit,
    onApplyAll: () -> Unit,
    onPublish: () -> Unit
) {
    val wordCount = state.composerText.trim().split(Regex("\\s+")).count { it.isNotBlank() }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth()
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
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Keyboard,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "Write a Post",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f)
                ) {
                    Text(
                        text = "Type Only · XP",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = state.composerLanguage == "en-US",
                    onClick = { onLanguageChange("en-US") },
                    label = { Text("English (US)") },
                    modifier = Modifier.testTag("community_lang_us")
                )
                FilterChip(
                    selected = state.composerLanguage == "en-GB",
                    onClick = { onLanguageChange("en-GB") },
                    label = { Text("English (UK)") },
                    modifier = Modifier.testTag("community_lang_uk")
                )
            }

            if (!state.pasteWarning.isNullOrBlank()) {
                StatusBanner(message = state.pasteWarning, tone = BannerTone.WARNING)
            }

            OutlinedTextField(
                value = state.composerText,
                onValueChange = onTextChange,
                placeholder = { Text("Practice writing in English! Share your daily routine, a goal, or an example sentence...") },
                minLines = 3,
                maxLines = 7,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("community_composer_input")
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "$wordCount words · ${state.composerText.length} / 1000",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Paste disabled",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onCheckWriting,
                    enabled = !state.isCheckingWriting && state.composerText.trim().length >= 3,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("community_check_writing_button")
                ) {
                    if (state.isCheckingWriting) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(6.dp))
                        Text("Checking...")
                    } else {
                        Icon(Icons.Filled.Spellcheck, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Check Writing", maxLines = 1)
                    }
                }

                Button(
                    onClick = onPublish,
                    enabled = !state.isPublishingPost && state.composerText.trim().length >= 5,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("community_post_button")
                ) {
                    if (state.isPublishingPost) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("Posting...")
                    } else {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Post", fontWeight = FontWeight.Bold)
                    }
                }
            }

            if (state.hasCheckedWriting && state.writingMatches.isEmpty()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        Icons.Filled.CheckCircle,
                        contentDescription = null,
                        tint = Color(0xFF10B981),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = "No grammar or spelling issues found!",
                        style = MaterialTheme.typography.labelMedium,
                        color = Color(0xFF10B981),
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            if (state.writingMatches.isNotEmpty()) {
                val (spellCount, grammarCount) = WritingMatchUtils.countIssues(state.writingMatches)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${state.writingMatches.size} Suggestions ($spellCount spell · $grammarCount grammar)",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold
                    )
                    if (state.writingMatches.any { it.replacements.isNotEmpty() }) {
                        TextButton(
                            onClick = onApplyAll,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("community_apply_all_button")
                        ) {
                            Icon(Icons.Filled.AutoFixHigh, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Apply All", fontWeight = FontWeight.Bold)
                        }
                    }
                }

                state.writingMatches.take(5).forEach { match ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = match.message,
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.Medium
                            )
                            if (match.explanationBn.isNotBlank()) {
                                Text(
                                    text = match.explanationBn,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                            if (match.replacements.isNotEmpty()) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    match.replacements.take(3).forEach { rep ->
                                        AssistChip(
                                            onClick = { onApplySuggestion(match, rep.value) },
                                            label = { Text(rep.value, fontWeight = FontWeight.Bold) }
                                        )
                                    }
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
fun CommunityPostCard(
    post: CommunityPostDto,
    isEditing: Boolean = false,
    editDraft: String = "",
    isSavingEdit: Boolean = false,
    onEditDraftChange: (String) -> Unit = {},
    onSaveEdit: () -> Unit = {},
    onCancelEdit: () -> Unit = {},
    onStartEdit: () -> Unit = {},
    onRequestDelete: () -> Unit = {},
    onToggleLike: () -> Unit,
    onOpenComments: () -> Unit,
    onWordTapped: (String) -> Unit,
    onOpenAuthorProfile: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val xpBg = if (isDark) Color(0xFF451A03) else Color(0xFFFEF3C7)
    val xpFg = if (isDark) Color(0xFFFCD34D) else Color(0xFFB45309)
    val hasUsername = !post.author.username.isNullOrBlank()

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("community_post_card_${post.id}")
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
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable(enabled = hasUsername, onClick = onOpenAuthorProfile)
                        .testTag("community_post_author_${post.id}")
                ) {
                    StudentAvatarImage(
                        photoUrl = post.author.photoUrl,
                        contentDescription = "${post.author.name} avatar",
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = post.author.name,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = xpBg
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.AutoAwesome,
                                        contentDescription = null,
                                        tint = xpFg,
                                        modifier = Modifier.size(11.dp)
                                    )
                                    Text(
                                        text = "${post.author.communityXp} XP",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = xpFg
                                    )
                                }
                            }
                        }

                        val meta = buildString {
                            if (hasUsername) append("@${post.author.username} · ")
                            append(formatRelativeTime(post.createdAt))
                            if (post.edited) append(" · Edited")
                        }
                        Text(
                            text = meta,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (hasUsername) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (post.isOwner && !isEditing) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = onStartEdit,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("community_edit_post_${post.id}")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Edit,
                                contentDescription = "Edit post",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        IconButton(
                            onClick = onRequestDelete,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("community_delete_post_${post.id}")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.DeleteOutline,
                                contentDescription = "Delete post",
                                tint = MaterialTheme.colorScheme.error,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }

            if (isEditing) {
                OutlinedTextField(
                    value = editDraft,
                    onValueChange = onEditDraftChange,
                    minLines = 3,
                    maxLines = 8,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(onClick = onCancelEdit, enabled = !isSavingEdit) {
                        Text("Cancel")
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = onSaveEdit,
                        enabled = !isSavingEdit && editDraft.trim().length >= 5,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(if (isSavingEdit) "Saving..." else "Save")
                    }
                }
            } else {
                // Reuses Reading's ClickableWordSentenceText for instant Bangla dictionary popup!
                ClickableWordSentenceText(
                    text = post.content,
                    highlightedVocabWords = emptySet(),
                    style = MaterialTheme.typography.bodyLarge.copy(
                        color = MaterialTheme.colorScheme.onSurface
                    ),
                    onWordTap = onWordTapped
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                val likeBg = if (post.likedByMe) {
                    MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.65f)
                } else {
                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
                }
                val likeFg = if (post.likedByMe) {
                    MaterialTheme.colorScheme.error
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                }

                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = likeBg,
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(14.dp))
                        .clickable(onClick = onToggleLike)
                        .testTag("community_like_${post.id}")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = if (post.likedByMe) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                            contentDescription = if (post.likedByMe) "Unlike post" else "Like post",
                            tint = likeFg,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "${post.likeCount} ${if (post.likeCount == 1) "Like" else "Likes"}",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = likeFg
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(14.dp))
                        .clickable(onClick = onOpenComments)
                        .testTag("community_comments_${post.id}")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ChatBubbleOutline,
                            contentDescription = "Open comments",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "${post.commentCount} ${if (post.commentCount == 1) "Comment" else "Comments"}",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LeaderboardTabContent(
    state: CommunityUiState,
    onRefresh: () -> Unit,
    onOpenPublicProfile: (String) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (state.myRank > 0 && state.myProfile != null) {
            item(key = "my_rank_card") {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.3f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "Your Community Rank",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "#${state.myRank} · ${state.myProfile.communityXp} XP",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Text(
                            text = "Lv.${state.myProfile.communityLevel.level} ${state.myProfile.communityLevel.title}",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }

        when {
            state.isLoadingLeaderboard && state.leaderboardItems.isEmpty() -> {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 36.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                }
            }

            !state.leaderboardError.isNullOrBlank() && state.leaderboardItems.isEmpty() -> {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(state.leaderboardError, color = MaterialTheme.colorScheme.error)
                        TextButton(onClick = onRefresh) { Text("Retry") }
                    }
                }
            }

            else -> {
                items(state.leaderboardItems, key = { it.id }) { entry ->
                    LeaderboardRowCard(
                        entry = entry,
                        onOpenProfile = {
                            entry.username?.takeIf { it.isNotBlank() }?.let(onOpenPublicProfile)
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun LeaderboardRowCard(
    entry: CommunityLeaderboardEntryDto,
    onOpenProfile: () -> Unit
) {
    val hasUsername = !entry.username.isNullOrBlank()
    val rankColor = when (entry.rank) {
        1 -> Color(0xFFD97706)
        2 -> Color(0xFF64748B)
        3 -> Color(0xFFB45309)
        else -> MaterialTheme.colorScheme.primary
    }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (entry.isMe) {
            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f)
        } else {
            MaterialTheme.colorScheme.surface
        },
        border = BorderStroke(
            1.dp,
            if (entry.isMe) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(enabled = hasUsername, onClick = onOpenProfile)
            .testTag("leaderboard_row_${entry.id}")
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = rankColor.copy(alpha = 0.14f),
                modifier = Modifier.size(36.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Text(
                        text = "#${entry.rank}",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = rankColor
                    )
                }
            }

            StudentAvatarImage(
                photoUrl = entry.photoUrl,
                contentDescription = "${entry.name} avatar",
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
            )

            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = entry.name,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (entry.isMe) {
                        Text(
                            text = "You",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
                Text(
                    text = buildString {
                        if (hasUsername) append("@${entry.username} · ")
                        append("Lv.${entry.communityLevel.level} ${entry.communityLevel.title}")
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = "${entry.communityXp} XP",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = "${entry.communityStats.postsCount} posts",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CommunityCommentsBottomSheet(
    post: CommunityPostDto,
    comments: List<CommunityCommentDto>,
    isLoading: Boolean,
    isSending: Boolean,
    draft: String,
    error: String?,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
    onDeleteComment: (String) -> Unit,
    onOpenAuthorProfile: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
                .imePadding()
                .testTag("community_comments_sheet"),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Comments (${post.commentCount})",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Icon(Icons.Filled.Close, contentDescription = "Close comments")
                }
            }

            HorizontalDivider()

            if (!error.isNullOrBlank()) {
                StatusBanner(message = error, tone = BannerTone.ERROR)
            }

            when {
                isLoading -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 28.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                }

                comments.isEmpty() -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            Icons.Filled.ModeComment,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(30.dp)
                        )
                        Text(
                            text = "No comments yet. Leave helpful feedback to earn XP!",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                else -> {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 320.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(comments, key = { it.id }) { comment ->
                            val hasUser = !comment.author.username.isNullOrBlank()
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.Top
                                ) {
                                    StudentAvatarImage(
                                        photoUrl = comment.author.photoUrl,
                                        contentDescription = "${comment.author.name} avatar",
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(CircleShape)
                                            .clickable(enabled = hasUser) {
                                                comment.author.username?.let(onOpenAuthorProfile)
                                            }
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Text(
                                                text = comment.author.name,
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold
                                            )
                                            if (hasUser) {
                                                Text(
                                                    text = "@${comment.author.username}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                            }
                                            Text(
                                                text = formatRelativeTime(comment.createdAt),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        Spacer(Modifier.height(3.dp))
                                        Text(
                                            text = comment.content,
                                            style = MaterialTheme.typography.bodyMedium
                                        )
                                    }
                                    if (comment.isOwner) {
                                        IconButton(
                                            onClick = { onDeleteComment(comment.id) },
                                            modifier = Modifier.minimumInteractiveComponentSize()
                                        ) {
                                            Icon(
                                                Icons.Filled.DeleteOutline,
                                                contentDescription = "Delete comment",
                                                tint = MaterialTheme.colorScheme.error,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = draft,
                    onValueChange = onDraftChange,
                    placeholder = { Text("Write a comment or correction...") },
                    singleLine = false,
                    maxLines = 3,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("community_comment_input")
                )
                Button(
                    onClick = onSend,
                    enabled = !isSending && draft.isNotBlank(),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .height(50.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("community_comment_send_button")
                ) {
                    if (isSending) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                    } else {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send comment")
                    }
                }
            }
        }
    }
}

private fun formatRelativeTime(iso: String?): String {
    if (iso.isNullOrBlank()) return "Just now"
    return runCatching {
        val instant = Instant.parse(iso)
        val diff = Duration.between(instant, Instant.now())
        val mins = diff.toMinutes()
        when {
            mins < 1 -> "Just now"
            mins < 60 -> "${mins}m ago"
            diff.toHours() < 24 -> "${diff.toHours()}h ago"
            diff.toDays() < 30 -> "${diff.toDays()}d ago"
            else -> iso.take(10)
        }
    }.getOrDefault("Recently")
}
