package com.example.feature.dashboard

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Style
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.domain.model.CefrLevelProgressItem
import com.example.domain.model.ModuleLevelProgressSummary
import com.example.domain.model.StudentLevelProgressData
import com.example.ui.theme.LocalIsDarkTheme
import java.util.Locale

private val CefrOrder = listOf("A1", "A2", "B1", "B2", "C1", "C2")

fun formatConnectedTalkDuration(totalSeconds: Int): String {
    val safe = totalSeconds.coerceAtLeast(0)
    if (safe == 0) return "0 min"
    if (safe < 60) return "$safe sec"
    val mins = safe / 60
    if (mins < 60) return "$mins min"
    val hours = mins / 60
    val rem = mins % 60
    return if (rem > 0) "${hours}h ${rem}m" else "${hours}h"
}

fun formatTimesTalkedLabel(sessions: Int): String =
    if (sessions == 1) "time talked" else "times talked"

fun shortSkillName(moduleKey: String): String = when (moduleKey.lowercase(Locale.US)) {
    "vocabulary" -> "Vocabulary"
    "patterns" -> "Patterns"
    "reading" -> "Reading"
    "listening" -> "Listening"
    else -> moduleKey.replaceFirstChar { it.titlecase(Locale.US) }
}

fun normalizeCefrLevels(summary: ModuleLevelProgressSummary): List<CefrLevelProgressItem> {
    val byCode = summary.levels.associateBy { it.level.uppercase(Locale.US) }
    return CefrOrder.map { code ->
        val existing = byCode[code]
        if (existing != null) {
            val total = existing.total.coerceAtLeast(0)
            val completed = existing.completed.coerceAtLeast(0)
            val percent = existing.percent.coerceIn(0, 100)
            existing.copy(level = code, total = total, completed = completed, percent = percent)
        } else {
            CefrLevelProgressItem(level = code, total = 0, completed = 0, percent = 0)
        }
    }
}

fun resolveActiveCefrLevel(summary: ModuleLevelProgressSummary): CefrLevelProgressItem {
    val levels = normalizeCefrLevels(summary)
    val explicit = summary.activeLevel.uppercase(Locale.US)
    levels.firstOrNull { it.level == explicit && (it.total > 0 || it.completed > 0) }
        ?.let { return it }
    levels.lastOrNull { it.completed > 0 }?.let { return it }
    return levels.firstOrNull { it.total > 0 } ?: levels.first()
}

private data class SkillTileSpec(
    val key: String,
    val label: String,
    val unit: String,
    val route: String,
    val icon: ImageVector,
    val accent: Color,
    val activeBg: Color,
    val summary: ModuleLevelProgressSummary
)

@Composable
fun CompactSkillProgressSection(
    levelProgress: StudentLevelProgressData,
    onOpenModuleRoute: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val cardBg = if (isDark) Color(0xFF131C31) else Color.White
    val tileIdleBg = if (isDark) Color(0xFF0F172A) else Color(0xFFF8FAFC)
    val border = if (isDark) Color(0xFF23304A) else Color(0xFFE5E7EB)
    val trackColor = if (isDark) Color(0xFF1E293B) else Color(0xFFE5E7EB)
    val textPrimary = if (isDark) Color(0xFFF8FAFC) else Color(0xFF111827)
    val textMuted = if (isDark) Color(0xFF94A3B8) else Color(0xFF6B7280)
    val emerald = if (isDark) Color(0xFF34D399) else Color(0xFF0E6B3B)
    val emeraldSoft = if (isDark) Color(0xFF0E2F21) else Color(0xFFE6F4EC)

    val specs = listOf(
        SkillTileSpec(
            key = "vocabulary",
            label = shortSkillName("vocabulary"),
            unit = "words",
            route = "vocabulary",
            icon = Icons.Filled.Style,
            accent = emerald,
            activeBg = if (isDark) Color(0xFF0E2C20) else Color(0xFFECFDF5),
            summary = levelProgress.vocabulary
        ),
        SkillTileSpec(
            key = "patterns",
            label = shortSkillName("patterns"),
            unit = "patterns",
            route = "patterns",
            icon = Icons.Filled.GraphicEq,
            accent = if (isDark) Color(0xFFC084FC) else Color(0xFF7C3AED),
            activeBg = if (isDark) Color(0xFF24173D) else Color(0xFFF5F3FF),
            summary = levelProgress.patterns
        ),
        SkillTileSpec(
            key = "reading",
            label = shortSkillName("reading"),
            unit = "passages",
            route = "reading",
            icon = Icons.Filled.AutoStories,
            accent = if (isDark) Color(0xFF2DD4BF) else Color(0xFF0F766E),
            activeBg = if (isDark) Color(0xFF0E2C2A) else Color(0xFFF0FDFA),
            summary = levelProgress.reading
        ),
        SkillTileSpec(
            key = "listening",
            label = shortSkillName("listening"),
            unit = "videos",
            route = "listening",
            icon = Icons.Filled.Headphones,
            accent = if (isDark) Color(0xFFFB7185) else Color(0xFFE11D48),
            activeBg = if (isDark) Color(0xFF311521) else Color(0xFFFFF1F2),
            summary = levelProgress.listening
        )
    )

    var selectedKey by remember { mutableStateOf("vocabulary") }
    val selected = specs.firstOrNull { it.key == selectedKey } ?: specs.first()
    val selectedLevels = remember(selected.summary) { normalizeCefrLevels(selected.summary) }
    val selectedActive = remember(selected.summary) { resolveActiveCefrLevel(selected.summary) }
    val selectedCompleted = selectedLevels.sumOf { it.completed }
    val selectedTotal = selectedLevels.sumOf { it.total }
    val overallPercent = levelProgress.overallRank.averagePercent.coerceIn(0, 100)

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = cardBg,
        border = BorderStroke(1.dp, border),
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp)
            .testTag("skill_progress_card")
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Skill Progress",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = textPrimary
                    )
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = emeraldSoft
                    ) {
                        Text(
                            text = "Overall · $overallPercent%",
                            style = MaterialTheme.typography.labelSmall.copy(
                                fontFeatureSettings = "tnum"
                            ),
                            fontWeight = FontWeight.Bold,
                            color = emerald,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }

                Box(
                    contentAlignment = Alignment.CenterEnd,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onOpenModuleRoute(selected.route) }
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                        .testTag("skill_progress_open_${selected.key}")
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = "Practice",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = selected.accent
                        )
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            contentDescription = "Open ${selected.label}",
                            tint = selected.accent,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                specs.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        pair.forEach { spec ->
                            val activeLevel = resolveActiveCefrLevel(spec.summary)
                            val isSelected = spec.key == selected.key
                            SkillSummaryTile(
                                spec = spec,
                                activeLevel = activeLevel,
                                isSelected = isSelected,
                                idleBg = tileIdleBg,
                                idleBorder = border,
                                trackColor = trackColor,
                                textPrimary = textPrimary,
                                textMuted = textMuted,
                                onClick = { selectedKey = spec.key },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            HorizontalDivider(color = border.copy(alpha = 0.7f))
            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${selected.label} levels (A1–C2)",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = textMuted
                )
                Text(
                    text = "$selectedCompleted/$selectedTotal ${selected.unit}",
                    style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                    color = textMuted
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                selectedLevels.forEach { item ->
                    val isActive = item.level == selectedActive.level
                    val isEmpty = item.total == 0
                    val animatedFraction by animateFloatAsState(
                        targetValue = item.percent.coerceIn(0, 100) / 100f,
                        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
                        label = "skill_bar_${selected.key}_${item.level}"
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .alpha(if (isEmpty) 0.45f else 1f)
                            .testTag("skill_level_row_${selected.key}_${item.level}")
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                            modifier = Modifier.width(104.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(5.dp)
                                    .clip(CircleShape)
                                    .background(if (isActive) selected.accent else Color.Transparent)
                            )
                            Text(
                                text = "${item.level} ${selected.label}",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (isActive) FontWeight.Bold else FontWeight.Medium,
                                color = if (isActive) textPrimary else textMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(6.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(trackColor)
                        ) {
                            if (animatedFraction > 0.005f) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxHeight()
                                        .fillMaxWidth(animatedFraction)
                                        .clip(RoundedCornerShape(999.dp))
                                        .background(selected.accent)
                                )
                            }
                        }

                        Text(
                            text = "${item.percent}%",
                            style = MaterialTheme.typography.labelMedium.copy(
                                fontFeatureSettings = "tnum"
                            ),
                            fontWeight = FontWeight.Bold,
                            color = textPrimary,
                            textAlign = TextAlign.End,
                            modifier = Modifier.widthIn(min = 34.dp)
                        )
                        Text(
                            text = if (isEmpty) "—" else "${item.completed}/${item.total}",
                            style = MaterialTheme.typography.labelSmall.copy(
                                fontFeatureSettings = "tnum"
                            ),
                            color = textMuted,
                            textAlign = TextAlign.End,
                            maxLines = 1,
                            modifier = Modifier.widthIn(min = 34.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SkillSummaryTile(
    spec: SkillTileSpec,
    activeLevel: CefrLevelProgressItem,
    isSelected: Boolean,
    idleBg: Color,
    idleBorder: Color,
    trackColor: Color,
    textPrimary: Color,
    textMuted: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val animatedFraction by animateFloatAsState(
        targetValue = activeLevel.percent.coerceIn(0, 100) / 100f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "skill_ring_${spec.key}"
    )

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (isSelected) spec.activeBg else idleBg,
        border = BorderStroke(
            width = if (isSelected) 1.25.dp else 1.dp,
            color = if (isSelected) spec.accent.copy(alpha = 0.65f) else idleBorder
        ),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .testTag("skill_progress_tile_${spec.key}")
    ) {
        Column(modifier = Modifier.padding(horizontal = 11.dp, vertical = 10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.size(34.dp)
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val strokePx = 3.dp.toPx()
                        drawArc(
                            color = trackColor,
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = strokePx, cap = StrokeCap.Round)
                        )
                        val sweep = 360f * animatedFraction
                        if (sweep > 0.5f) {
                            drawArc(
                                color = spec.accent,
                                startAngle = -90f,
                                sweepAngle = sweep,
                                useCenter = false,
                                style = Stroke(width = strokePx, cap = StrokeCap.Round)
                            )
                        }
                    }
                    Icon(
                        imageVector = spec.icon,
                        contentDescription = null,
                        tint = spec.accent,
                        modifier = Modifier.size(15.dp)
                    )
                }

                Text(
                    text = "${activeLevel.percent}%",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontFeatureSettings = "tnum",
                        fontSize = 17.sp
                    ),
                    fontWeight = FontWeight.ExtraBold,
                    color = textPrimary,
                    maxLines = 1
                )
            }

            Spacer(modifier = Modifier.height(7.dp))
            Text(
                text = "${activeLevel.level} ${spec.label}",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "${activeLevel.completed}/${activeLevel.total} ${spec.unit}",
                style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                color = textMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun BornozaTalkProgressCard(
    sessions: Int,
    connectedSeconds: Int,
    onOpenTalk: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val cardBg = if (isDark) Color(0xFF131C31) else Color.White
    val border = if (isDark) Color(0xFF23304A) else Color(0xFFE5E7EB)
    val stripBg = if (isDark) Color(0xFF0F172A) else Color(0xFFF8FAFC)
    val indigo = if (isDark) Color(0xFF818CF8) else Color(0xFF4F46E5)
    val indigoSoft = if (isDark) Color(0xFF1E2246) else Color(0xFFEEF2FF)
    val textPrimary = if (isDark) Color(0xFFF8FAFC) else Color(0xFF111827)
    val textMuted = if (isDark) Color(0xFF94A3B8) else Color(0xFF6B7280)
    val safeSessions = sessions.coerceAtLeast(0)

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = cardBg,
        border = BorderStroke(1.dp, border),
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(bottom = 12.dp)
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(18.dp))
            .clickable(onClick = onOpenTalk)
            .testTag("bornoza_talk_progress_card")
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(indigoSoft)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Videocam,
                        contentDescription = null,
                        tint = indigo,
                        modifier = Modifier.size(19.dp)
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Bornoza Talk",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Connected time only · excludes loading",
                        style = MaterialTheme.typography.labelSmall,
                        color = textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                    contentDescription = "Open Bornoza Talk",
                    tint = textMuted,
                    modifier = Modifier.size(18.dp)
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(stripBg)
                    .padding(vertical = 9.dp, horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "$safeSessions",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontFeatureSettings = "tnum"
                        ),
                        fontWeight = FontWeight.ExtraBold,
                        color = textPrimary
                    )
                    Text(
                        text = formatTimesTalkedLabel(safeSessions),
                        style = MaterialTheme.typography.labelSmall,
                        color = textMuted,
                        maxLines = 1
                    )
                }
                Box(
                    modifier = Modifier
                        .width(1.dp)
                        .height(26.dp)
                        .background(border)
                )
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = formatConnectedTalkDuration(connectedSeconds),
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontFeatureSettings = "tnum"
                        ),
                        fontWeight = FontWeight.ExtraBold,
                        color = textPrimary
                    )
                    Text(
                        text = "connected",
                        style = MaterialTheme.typography.labelSmall,
                        color = textMuted,
                        maxLines = 1
                    )
                }
            }
        }
    }
}
