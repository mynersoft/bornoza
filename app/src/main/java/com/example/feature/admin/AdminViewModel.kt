package com.example.feature.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.toUserFriendlyBackendMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface AdminAccessState {
    data object Checking : AdminAccessState
    data object Allowed : AdminAccessState
    data class Denied(val reason: String) : AdminAccessState
}

data class AdminListState(
    val loading: Boolean = false,
    val patterns: List<AdminPatternSummary> = emptyList(),
    val importingCsv: Boolean = false,
    val csvImportSummary: PatternCsvImportSummary? = null,
    val message: String? = null
)

data class AdminEditState(
    val loading: Boolean = false,
    val saving: Boolean = false,
    val form: PatternForm = PatternForm(),
    val dirty: Boolean = false,
    val message: String? = null
) {
    val isNew get() = form.id == null
}

class AdminViewModel : ViewModel() {

    private val _access = MutableStateFlow<AdminAccessState>(AdminAccessState.Checking)
    val access: StateFlow<AdminAccessState> = _access.asStateFlow()

    private val _list = MutableStateFlow(AdminListState())
    val list: StateFlow<AdminListState> = _list.asStateFlow()

    private val _edit = MutableStateFlow(AdminEditState())
    val edit: StateFlow<AdminEditState> = _edit.asStateFlow()

    fun verifyAccessAndLoad() {
        viewModelScope.launch {
            _access.value = AdminAccessState.Checking
            val ok = AdminApi.isAdmin()
            if (ok) {
                _access.value = AdminAccessState.Allowed
                loadList()
            } else {
                _access.value = AdminAccessState.Denied(
                    "Only verified administrators can access the Admin Dashboard."
                )
            }
        }
    }

    // ---------- list ----------
    fun loadList() {
        viewModelScope.launch {
            _list.update { it.copy(loading = true) }
            try {
                val items = AdminApi.listPatterns()
                _list.update { it.copy(loading = false, patterns = items) }
            } catch (e: Exception) {
                _list.update { it.copy(loading = false, message = e.toUserFriendlyBackendMessage("Failed to load patterns. Please try again.")) }
            }
        }
    }

    fun deletePattern(id: String) {
        viewModelScope.launch {
            try {
                AdminApi.deletePattern(id)
                _list.update { it.copy(message = "Deleted") }
                loadList()
            } catch (e: Exception) {
                _list.update { it.copy(message = e.toUserFriendlyBackendMessage("Could not delete pattern. Please try again.")) }
            }
        }
    }

    fun importPatternsCsv(
        csvText: String,
        defaultCategoryName: String = "All",
        defaultIsPremium: Boolean = false,
        defaultLevel: String = "A1"
    ) {
        if (_list.value.importingCsv) return
        val chunks = PatternCsvImportHelper.splitIntoChunks(csvText, maxRowsPerChunk = 200)
        if (chunks.isEmpty()) {
            _list.update { it.copy(message = "Please paste CSV content or choose a .csv file.") }
            return
        }
        viewModelScope.launch {
            _list.update { it.copy(importingCsv = true, csvImportSummary = null) }
            try {
                var totalRows = 0
                var inserted = 0
                var duplicates = 0
                val errors = mutableListOf<String>()
                chunks.forEach { chunk ->
                    val batch = AdminApi.importPatternsCsv(
                        csvText = chunk,
                        defaultCategoryName = defaultCategoryName,
                        defaultIsPremium = defaultIsPremium,
                        defaultLevel = defaultLevel
                    )
                    totalRows += batch.totalRows
                    inserted += batch.inserted
                    duplicates += batch.duplicates
                    errors.addAll(batch.errors)
                }
                val summary = PatternCsvImportSummary(
                    totalRows = totalRows,
                    inserted = inserted,
                    duplicates = duplicates,
                    errors = errors
                )
                _list.update {
                    it.copy(
                        importingCsv = false,
                        csvImportSummary = summary,
                        message = "Imported ${summary.inserted} of ${summary.totalRows} pattern(s)"
                    )
                }
                loadList()
            } catch (e: Exception) {
                _list.update {
                    it.copy(
                        importingCsv = false,
                        message = e.toUserFriendlyBackendMessage("Pattern CSV import failed. Please try again.")
                    )
                }
            }
        }
    }

    fun clearListMessage() = _list.update { it.copy(message = null) }

    // ---------- open editor ----------
    fun openNew() {
        _edit.value = AdminEditState()
    }

    fun openEdit(id: String) {
        viewModelScope.launch {
            _edit.value = AdminEditState(loading = true)
            try {
                _edit.value = AdminEditState(form = AdminApi.getPattern(id))
            } catch (e: Exception) {
                _edit.value = AdminEditState(message = e.toUserFriendlyBackendMessage("Failed to load pattern details."))
            }
        }
    }

    fun clearEditMessage() = _edit.update { it.copy(message = null) }

    // ---------- form editing ----------
    private fun editForm(block: (PatternForm) -> PatternForm) =
        _edit.update { it.copy(form = block(it.form), dirty = true) }

    fun setTitle(v: String) = editForm { it.copy(title = v) }
    fun setMeaning(v: String) = editForm { it.copy(meaning = v) }
    fun setCategoryName(v: String) = editForm { it.copy(categoryName = v) }
    fun setLevel(v: String) = editForm { it.copy(level = v) }
    fun setExplanation(v: String) = editForm { it.copy(explanation = v) }
    fun setPremium(v: Boolean) = editForm { it.copy(isPremium = v) }
    fun setOrder(v: String) = editForm { it.copy(order = v.filter(Char::isDigit)) }

    fun setExampleEn(i: Int, v: String) = editForm { f ->
        f.copy(examples = f.examples.mapIndexed { j, e -> if (j == i) e.copy(en = v) else e })
    }

    fun setExampleBn(i: Int, v: String) = editForm { f ->
        f.copy(examples = f.examples.mapIndexed { j, e -> if (j == i) e.copy(bn = v) else e })
    }

    fun addExample() = editForm { it.copy(examples = it.examples + ExampleForm()) }

    fun removeExample(i: Int) = editForm { f ->
        f.copy(examples = f.examples.filterIndexed { j, _ -> j != i })
    }

    // ---------- save ----------
    fun save() {
        val form = _edit.value.form
        if (form.title.isBlank() || form.meaning.isBlank()) {
            _edit.update { it.copy(message = "Title and meaning are required") }
            return
        }
        viewModelScope.launch {
            _edit.update { it.copy(saving = true) }
            try {
                val id = AdminApi.savePattern(form)
                val fresh = AdminApi.getPattern(id)
                _edit.value = AdminEditState(form = fresh, message = "Saved")
            } catch (e: Exception) {
                _edit.update { it.copy(saving = false, message = e.toUserFriendlyBackendMessage("Could not save changes. Please try again.")) }
            }
        }
    }
}