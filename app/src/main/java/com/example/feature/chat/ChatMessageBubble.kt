package com.example.feature.chat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Reply
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Translate
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.core.common.IsoTimeCompat
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.ChatReplyQuote
import com.example.feature.reading.ui.ClickableWordSentenceText
import com.example.ui.theme.LocalIsDarkTheme
import kotlin.math.abs

private val OutgoingGreen = Color(0xFF0E7A3E)

private val AvatarPalette = listOf(
    Color(0xFF0E5A3E),
    Color(0xFF0F766E),
    Color(0xFF6D28D9),
    Color(0xFF0369A1),
    Color(0xFFB45309)
)

private val AvatarNamePaletteDark = listOf(
    Color(0xFF34D399),
    Color(0xFF2DD4BF),
    Color(0xFFA78BFA),
    Color(0xFF38BDF8),
    Color(0xFFFBBF24)
)

@Composable
fun ChatDateDivider(label: String) {
    val isDark = LocalIsDarkTheme.current
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (isDark) Color(0xFF1F2B25) else Color(0xFFE7EAE7)
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = if (isDark) Color(0xFFC5D0CA) else Color(0xFF4B5563),
                fontWeight = FontWeight.Medium,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 5.dp)
            )
        }
    }
}

fun ChatMessageItem.displayTextForViewer(): String = text

@Composable
fun ChatMessageBubbleRow(
    msg: ChatMessageItem,
    isHighlighted: Boolean = false,
    translatedText: String? = null,
    isTranslating: Boolean = false,
    showTranslation: Boolean = false,
    translationError: String? = null,
    onToggleTranslate: (() -> Unit)? = null,
    onWordClick: ((String) -> Unit)? = null,
    onReply: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val timeLabel = remember(msg.createdAt) { formatMessageTime(msg.createdAt) }
    val rowModifier = if (isHighlighted) {
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (isDark) Color(0xFF163828) else Color(0xFFDDF7E6))
            .padding(horizontal = 4.dp, vertical = 2.dp)
    } else {
        Modifier.fillMaxWidth()
    }

    Box(modifier = rowModifier) {
        if (msg.isMine) {
            OutgoingBubble(
                msg = msg,
                timeLabel = timeLabel,
                translatedText = translatedText,
                isTranslating = isTranslating,
                showTranslation = showTranslation,
                translationError = translationError,
                onToggleTranslate = onToggleTranslate,
                onWordClick = onWordClick,
                onReply = onReply
            )
        } else {
            IncomingBubble(
                msg = msg,
                timeLabel = timeLabel,
                translatedText = translatedText,
                isTranslating = isTranslating,
                showTranslation = showTranslation,
                translationError = translationError,
                onToggleTranslate = onToggleTranslate,
                onWordClick = onWordClick,
                onReply = onReply
            )
        }
    }
}

@Composable
private fun IncomingBubble(
    msg: ChatMessageItem,
    timeLabel: String,
    translatedText: String?,
    isTranslating: Boolean,
    showTranslation: Boolean,
    translationError: String?,
    onToggleTranslate: (() -> Unit)?,
    onWordClick: ((String) -> Unit)?,
    onReply: () -> Unit
) {
    val context = LocalContext.current
    val isDark = LocalIsDarkTheme.current
    val paletteIdx = remember(msg.senderId) {
        abs(msg.senderId.hashCode()) % AvatarPalette.size
    }
    val accent = AvatarPalette[paletteIdx]
    val senderNameColor = if (isDark) AvatarNamePaletteDark[paletteIdx] else accent
    val mutedColor = if (isDark) Color(0xFF9CA3AF) else Color(0xFF6B7280)
    val initials = remember(msg.senderName) {
        msg.senderName
            .trim()
            .split(Regex("\\s+"))
            .filter { it.isNotBlank() }
            .take(2)
            .joinToString("") { it.take(1).uppercase() }
            .ifBlank { "S" }
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(CircleShape)
                .background(accent),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = initials,
                color = Color.White,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold
            )
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = msg.senderName,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = senderNameColor
                )
                if (msg.senderBadge.isNotBlank()) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = when {
                            msg.senderBadge == "Admin" -> Color(0xFFF6C644)
                            isDark -> Color(0xFF173827)
                            else -> Color(0xFFE8F3EC)
                        }
                    ) {
                        Text(
                            text = msg.senderBadge,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = when {
                                msg.senderBadge == "Admin" -> Color(0xFF451A03)
                                isDark -> Color(0xFF34D399)
                                else -> OutgoingGreen
                            },
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            Row(verticalAlignment = Alignment.Bottom) {
                Surface(
                    shape = RoundedCornerShape(
                        topStart = 18.dp,
                        topEnd = 18.dp,
                        bottomEnd = 18.dp,
                        bottomStart = 6.dp
                    ),
                    color = if (isDark) Color(0xFF17221D) else Color.White,
                    border = BorderStroke(
                        1.dp,
                        if (isDark) Color(0xFF273931) else Color(0xFFE6EBE6)
                    ),
                    shadowElevation = if (isDark) 0.dp else 0.5.dp,
                    modifier = Modifier
                        .widthIn(max = 285.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .clickable(onClick = onReply)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        msg.replyTo?.let { quote ->
                            ReplyQuoteCard(quote = quote, isOutgoingBubble = false)
                        }
                        if (onWordClick != null) {
                            ClickableWordSentenceText(
                                text = msg.displayTextForViewer(),
                                highlightedVocabWords = emptySet(),
                                style = MaterialTheme.typography.bodyLarge.copy(
                                    color = if (isDark) Color(0xFFF1F5F3) else Color(0xFF111827)
                                ),
                                onWordTap = onWordClick
                            )
                        } else {
                            SelectionContainer {
                                Text(
                                    text = msg.displayTextForViewer(),
                                    style = MaterialTheme.typography.bodyLarge,
                                    color = if (isDark) Color(0xFFF1F5F3) else Color(0xFF111827)
                                )
                            }
                        }
                        if (showTranslation || isTranslating || !translationError.isNullOrBlank()) {
                            MessageTranslationBox(
                                translatedText = translatedText,
                                isTranslating = isTranslating,
                                error = translationError,
                                isOutgoingBubble = false
                            )
                        }
                    }
                }
                if (onToggleTranslate != null && msg.displayTextForViewer().isNotBlank()) {
                    IconButton(
                        onClick = onToggleTranslate,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .size(36.dp)
                            .testTag("chat_translate_${msg.id}")
                    ) {
                        if (isTranslating) {
                            CircularProgressIndicator(
                                strokeWidth = 1.8.dp,
                                color = Color(0xFF00A884),
                                modifier = Modifier.size(15.dp)
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Filled.Translate,
                                contentDescription = if (showTranslation) {
                                    "Hide Bangla translation"
                                } else {
                                    "Translate message to Bangla"
                                },
                                tint = if (showTranslation) Color(0xFF00A884) else mutedColor,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                }
                IconButton(
                    onClick = onReply,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .size(36.dp)
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.Reply,
                        contentDescription = "Reply to ${msg.senderName}",
                        tint = mutedColor,
                        modifier = Modifier.size(16.dp)
                    )
                }
                IconButton(
                    onClick = { copyChatText(context, msg.displayTextForViewer()) },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .size(36.dp)
                        .testTag("chat_copy_incoming_${msg.id}")
                ) {
                    Icon(
                        imageVector = Icons.Filled.ContentCopy,
                        contentDescription = "Copy message from ${msg.senderName}",
                        tint = mutedColor,
                        modifier = Modifier.size(15.dp)
                    )
                }
            }

            if (timeLabel.isNotBlank()) {
                Text(
                    text = timeLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = mutedColor,
                    modifier = Modifier.padding(start = 4.dp)
                )
            }
        }
    }
}

@Composable
private fun OutgoingBubble(
    msg: ChatMessageItem,
    timeLabel: String,
    translatedText: String?,
    isTranslating: Boolean,
    showTranslation: Boolean,
    translationError: String?,
    onToggleTranslate: (() -> Unit)?,
    onWordClick: ((String) -> Unit)?,
    onReply: () -> Unit
) {
    val context = LocalContext.current
    val mutedColor = if (LocalIsDarkTheme.current) Color(0xFF9CA3AF) else Color(0xFF6B7280)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        horizontalAlignment = Alignment.End
    ) {
        Surface(
            shape = RoundedCornerShape(
                topStart = 18.dp,
                topEnd = 18.dp,
                bottomStart = 18.dp,
                bottomEnd = 6.dp
            ),
            color = OutgoingGreen,
            modifier = Modifier
                .widthIn(max = 310.dp)
                .clip(RoundedCornerShape(18.dp))
                .clickable(onClick = onReply)
                .testTag("chat_outgoing_bubble_${msg.id}")
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                msg.replyTo?.let { quote ->
                    ReplyQuoteCard(quote = quote, isOutgoingBubble = true)
                }
                if (onWordClick != null) {
                    ClickableWordSentenceText(
                        text = msg.text,
                        highlightedVocabWords = emptySet(),
                        style = MaterialTheme.typography.bodyLarge.copy(
                            color = Color.White,
                            fontWeight = FontWeight.Normal
                        ),
                        onWordTap = onWordClick
                    )
                } else {
                    SelectionContainer {
                        Text(
                            text = msg.text,
                            style = MaterialTheme.typography.bodyLarge,
                            color = Color.White,
                            fontWeight = FontWeight.Normal
                        )
                    }
                }
                if (showTranslation || isTranslating || !translationError.isNullOrBlank()) {
                    MessageTranslationBox(
                        translatedText = translatedText,
                        isTranslating = isTranslating,
                        error = translationError,
                        isOutgoingBubble = true
                    )
                }
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            modifier = Modifier.padding(top = 2.dp, end = 4.dp)
        ) {
            if (onToggleTranslate != null && msg.text.isNotBlank()) {
                IconButton(
                    onClick = onToggleTranslate,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .size(28.dp)
                        .testTag("chat_translate_${msg.id}")
                ) {
                    if (isTranslating) {
                        CircularProgressIndicator(
                            strokeWidth = 1.8.dp,
                            color = Color(0xFF00A884),
                            modifier = Modifier.size(14.dp)
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Filled.Translate,
                            contentDescription = if (showTranslation) {
                                "Hide Bangla translation"
                            } else {
                                "Translate your message to Bangla"
                            },
                            tint = if (showTranslation) Color(0xFF00A884) else mutedColor,
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
            IconButton(
                onClick = { copyChatText(context, msg.text) },
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .size(28.dp)
                    .testTag("chat_copy_outgoing_${msg.id}")
            ) {
                Icon(
                    imageVector = Icons.Filled.ContentCopy,
                    contentDescription = "Copy your message",
                    tint = mutedColor,
                    modifier = Modifier.size(14.dp)
                )
            }
            if (timeLabel.isNotBlank()) {
                Text(
                    text = timeLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = mutedColor
                )
            }
        }
    }
}

@Composable
private fun MessageTranslationBox(
    translatedText: String?,
    isTranslating: Boolean,
    error: String?,
    isOutgoingBubble: Boolean
) {
    val isDark = LocalIsDarkTheme.current
    val bg = when {
        isOutgoingBubble -> Color.Black.copy(alpha = 0.22f)
        isDark -> Color(0xFF102A22)
        else -> Color(0xFFEAF7F1)
    }
    val labelColor = when {
        isOutgoingBubble -> Color(0xFFA7F3D0)
        isDark -> Color(0xFF34D399)
        else -> Color(0xFF0F766E)
    }
    val bodyColor = when {
        isOutgoingBubble -> Color.White
        isDark -> Color(0xFFD1FAE5)
        else -> Color(0xFF115E59)
    }

    Surface(
        shape = RoundedCornerShape(10.dp),
        color = bg,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = "বাংলা",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                color = labelColor
            )
            when {
                isTranslating -> Text(
                    text = "অনুবাদ হচ্ছে...",
                    style = MaterialTheme.typography.bodySmall,
                    color = bodyColor.copy(alpha = 0.85f)
                )
                !error.isNullOrBlank() -> Text(
                    text = error,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isOutgoingBubble) Color(0xFFFECACA) else Color(0xFFDC2626)
                )
                !translatedText.isNullOrBlank() -> Text(
                    text = translatedText,
                    style = MaterialTheme.typography.bodyMedium,
                    color = bodyColor
                )
            }
        }
    }
}

@Composable
private fun ReplyQuoteCard(
    quote: ChatReplyQuote,
    isOutgoingBubble: Boolean
) {
    val isDark = LocalIsDarkTheme.current
    val bg = when {
        isOutgoingBubble -> Color.White.copy(alpha = 0.16f)
        isDark -> Color(0xFF202F28)
        else -> Color(0xFFF2F4F2)
    }
    val barColor = when {
        isOutgoingBubble -> Color(0xFFA7F3D0)
        isDark -> Color(0xFF34D399)
        else -> OutgoingGreen
    }
    val nameColor = when {
        isOutgoingBubble -> Color(0xFFD1FAE5)
        isDark -> Color(0xFF34D399)
        else -> OutgoingGreen
    }
    val previewColor = when {
        isOutgoingBubble -> Color.White.copy(alpha = 0.9f)
        isDark -> Color(0xFFD1DBD5)
        else -> Color(0xFF374151)
    }

    Surface(
        shape = RoundedCornerShape(10.dp),
        color = bg,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(modifier = Modifier.height(IntrinsicSize.Min)) {
            Box(
                modifier = Modifier
                    .width(3.5.dp)
                    .fillMaxHeight()
                    .background(barColor)
            )
            Column(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = quote.senderName,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = nameColor
                )
                Text(
                    text = quote.textPreview,
                    style = MaterialTheme.typography.bodySmall,
                    color = previewColor,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

fun formatMessageTime(iso: String): String = IsoTimeCompat.formatLocalTime(iso)

fun formatDateDivider(iso: String): String = IsoTimeCompat.formatDateDivider(iso)

private fun copyChatText(context: Context, text: String) {
    if (text.isBlank()) return
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
    cm.setPrimaryClip(ClipData.newPlainText("Chat Message", text))
    Toast.makeText(context, "Message copied", Toast.LENGTH_SHORT).show()
}
