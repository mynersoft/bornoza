package com.example.feature.community

import android.content.Intent
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.ads.BannerAdMode
import com.example.core.ads.ReusableBannerAd
import com.example.core.network.NetworkMonitor
import com.example.core.ui.BannerTone
import com.example.core.ui.StatusBanner
import com.example.core.ui.StudentAvatarImage
import com.example.feature.reading.ui.WordPopupSheet

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudentPublicProfileRoute(
    username: String,
    onBack: () -> Unit,
    vm: CommunityViewModel = viewModel()
) {
    val state by vm.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val isOnline by remember(context) {
        NetworkMonitor.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = NetworkMonitor.isDeviceOnline(context))
    val clipboard = LocalClipboardManager.current
    var copiedMessage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(username) {
        vm.loadPublicProfile(username)
    }

    val cleanUsername = username.trim().removePrefix("@").lowercase()
    val shareUrl = state.publicProfile?.profileUrl?.takeIf { it.isNotBlank() }
        ?: "https://bornoza.vercel.app/u/$cleanUsername"

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "@$cleanUsername",
                        fontWeight = FontWeight.Bold
                    )
                },
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("public_profile_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(shareUrl))
                            copiedMessage = "Profile link copied: $shareUrl"
                        },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("public_profile_copy_button")
                    ) {
                        Icon(Icons.Filled.ContentCopy, contentDescription = "Copy profile link")
                    }
                    IconButton(
                        onClick = {
                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, "Check out @$cleanUsername on Bornoza: $shareUrl")
                            }
                            context.startActivity(Intent.createChooser(sendIntent, "Share student profile"))
                        },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("public_profile_share_button")
                    ) {
                        Icon(Icons.Filled.Share, contentDescription = "Share profile")
                    }
                }
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when {
                state.isLoadingPublicProfile && state.publicProfile == null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }

                !state.publicProfileError.isNullOrBlank() && state.publicProfile == null -> {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = state.publicProfileError ?: "Student profile not found.",
                            color = MaterialTheme.colorScheme.error
                        )
                        OutlinedButton(onClick = { vm.loadPublicProfile(cleanUsername) }) {
                            Text("Retry")
                        }
                    }
                }

                else -> {
                    val profile = state.publicProfile
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 640.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        if (!copiedMessage.isNullOrBlank()) {
                            item {
                                StatusBanner(message = copiedMessage, tone = BannerTone.SUCCESS)
                            }
                        }

                        if (profile != null) {
                            item(key = "header") {
                                val lvl = profile.communityLevel
                                Surface(
                                    shape = RoundedCornerShape(22.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(20.dp),
                                        verticalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                                        ) {
                                            StudentAvatarImage(
                                                photoUrl = profile.photoUrl,
                                                contentDescription = "${profile.name} avatar",
                                                modifier = Modifier
                                                    .size(64.dp)
                                                    .clip(CircleShape)
                                            )
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = profile.name,
                                                    style = MaterialTheme.typography.titleLarge,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    text = "@${profile.username ?: cleanUsername}",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                                profile.learningLevel?.takeIf { it.isNotBlank() }?.let { lvlStr ->
                                                    Text(
                                                        text = "Level: ${lvlStr.replaceFirstChar { c -> c.uppercase() }}",
                                                        style = MaterialTheme.typography.labelMedium,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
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
                                                    text = "Lv.${lvl.level} ${lvl.title}",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    text = "${profile.communityXp} XP",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                            }
                                            LinearProgressIndicator(
                                                progress = { (lvl.progressPercent / 100f).coerceIn(0f, 1f) },
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .height(7.dp)
                                                    .clip(RoundedCornerShape(4.dp))
                                            )
                                        }

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            ProfileStatPill("Posts", profile.communityStats.postsCount, Modifier.weight(1f))
                                            ProfileStatPill("Comments", profile.communityStats.commentsCount, Modifier.weight(1f))
                                            ProfileStatPill("Likes Given", profile.communityStats.likesGivenCount, Modifier.weight(1f))
                                            ProfileStatPill("Likes", profile.communityStats.likesReceivedCount, Modifier.weight(1f))
                                        }

                                        TextButton(
                                            onClick = {
                                                clipboard.setText(AnnotatedString(shareUrl))
                                                copiedMessage = "Profile link copied!"
                                            }
                                        ) {
                                            Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(shareUrl)
                                        }
                                    }
                                }
                            }
                        }

                        item {
                            Text(
                                text = "Recent Posts (${state.publicPosts.size})",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        if (state.publicPosts.isEmpty()) {
                            item {
                                Text(
                                    text = "No community posts yet.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        } else {
                            items(state.publicPosts, key = { it.id }) { post ->
                                CommunityPostCard(
                                    post = post,
                                    onToggleLike = { vm.toggleLike(post.id) },
                                    onOpenComments = { vm.openComments(post) },
                                    onWordTapped = vm::onWordTapped,
                                    onOpenAuthorProfile = {}
                                )
                            }
                        }

                        if (profile != null) {
                            item(key = "public_profile_ad_banner") {
                                ReusableBannerAd(
                                    isOnline = isOnline,
                                    mode = BannerAdMode.AnchoredAdaptive,
                                    sponsoredLabel = "Sponsored",
                                    cardTestTag = "public_profile_ad_card"
                                )
                            }
                        }

                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
            }
        }
    }

    if (state.activeCommentsPost != null) {
        CommunityCommentsBottomSheet(
            post = state.activeCommentsPost!!,
            comments = state.comments,
            isLoading = state.isLoadingComments,
            isSending = state.isSendingComment,
            draft = state.commentDraft,
            error = state.commentsError,
            onDraftChange = vm::updateCommentDraft,
            onSend = vm::sendComment,
            onDeleteComment = vm::deleteComment,
            onOpenAuthorProfile = { nextUser ->
                vm.closeComments()
                if (!nextUser.equals(cleanUsername, ignoreCase = true)) {
                    vm.loadPublicProfile(nextUser)
                }
            },
            onDismiss = vm::closeComments
        )
    }

    WordPopupSheet(
        state = state.wordPopup,
        onListenWord = vm::listenPopupWord,
        onSaveToVocabulary = vm::savePopupWordToVocabulary,
        onDismiss = vm::dismissWordPopup
    )
}

@Composable
private fun ProfileStatPill(
    label: String,
    value: Int,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "$value",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.ExtraBold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
