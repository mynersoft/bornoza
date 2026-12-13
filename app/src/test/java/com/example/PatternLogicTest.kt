package com.example

import com.example.data.repository.PatternSummary
import com.example.feature.pattern.PatternDetailUiState
import com.example.feature.pattern.PatternListUiState
import com.example.feature.pattern.PatternViewModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PatternLogicTest {

    private fun samplePatterns(): List<PatternSummary> = listOf(
        PatternSummary(
            id = "p1",
            title = "I feel like + V-ing",
            meaning = "আমার কিছু করতে ইচ্ছা করছে",
            categoryName = "Daily Life",
            isPremium = false,
            order = 1,
            sentenceCount = 5
        ),
        PatternSummary(
            id = "p2",
            title = "It takes time to + V1",
            meaning = "কোনো কিছু করতে সময় লাগে",
            categoryName = "Conversation",
            isPremium = false,
            order = 2,
            sentenceCount = 4
        ),
        PatternSummary(
            id = "p3",
            title = "Used to + V1",
            meaning = "অতীতে কোনো কিছু করতাম",
            categoryName = "Daily Life",
            isPremium = true,
            order = 3,
            sentenceCount = 6
        )
    )

    @Test
    fun `pattern summary defaults categoryName to All`() {
        val summary = PatternSummary(
            id = "p0",
            title = "Test",
            meaning = "Meaning",
            isPremium = false,
            order = 0,
            sentenceCount = 0
        )
        assertEquals("All", summary.categoryName)
    }

    @Test
    fun `pattern list state defaults to All category and filters by selectedCategory`() {
        val items = samplePatterns()
        val state = PatternListUiState(isLoading = false, patterns = items)
        assertEquals("All", state.selectedCategory)

        val dailyLife = state.copy(selectedCategory = "Daily Life")
        val filtered = dailyLife.patterns.filter {
            it.categoryName.equals(dailyLife.selectedCategory, ignoreCase = true)
        }
        assertEquals(listOf("p1", "p3"), filtered.map { it.id })
    }

    @Test
    fun `activePatternSequence filters by category and falls back to all patterns`() {
        val items = samplePatterns()
        assertEquals(
            listOf("p1", "p2", "p3"),
            PatternViewModel.activePatternSequence(items, "All").map { it.id }
        )
        assertEquals(
            listOf("p1", "p3"),
            PatternViewModel.activePatternSequence(items, "Daily Life").map { it.id }
        )
        assertEquals(
            listOf("p1", "p2", "p3"),
            PatternViewModel.activePatternSequence(items, "Unknown").map { it.id }
        )
    }

    @Test
    fun `pattern detail ui state defaults navigation fields safely`() {
        val state = PatternDetailUiState()
        assertNull(state.previousPattern)
        assertNull(state.nextPattern)
        assertEquals(0, state.currentPosition)
        assertEquals(0, state.totalPatterns)
    }

    @Test
    fun `isReadOnlyFilter enables read-only only when level or category diverges from profile`() {
        assertEquals(false, PatternViewModel.isReadOnlyFilter("A1", "All", "A1"))
        assertEquals(false, PatternViewModel.isReadOnlyFilter("ALL", "All", null))
        assertEquals(true, PatternViewModel.isReadOnlyFilter("B1", "All", "A1"))
        assertEquals(true, PatternViewModel.isReadOnlyFilter("ALL", "All", "A1"))
        assertEquals(true, PatternViewModel.isReadOnlyFilter("A1", "Daily Life", "A1"))
        assertEquals(true, PatternViewModel.isReadOnlyFilter("A2", "All", null))
    }
}
