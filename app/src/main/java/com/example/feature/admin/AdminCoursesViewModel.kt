package com.example.feature.admin

import android.content.ContentResolver
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.toUserFriendlyBackendMessage
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

enum class AdminCoursesScreenMode {
    COURSES,
    SYLLABUS,
    LESSON_EDITOR
}

data class AdminCoursesUiState(
    val mode: AdminCoursesScreenMode = AdminCoursesScreenMode.COURSES,
    val loading: Boolean = false,
    val saving: Boolean = false,
    val uploadingKind: String? = null,
    val searchQuery: String = "",
    val courses: List<AdminCourseSummary> = emptyList(),
    val selectedCourse: AdminCourseDetail? = null,
    val selectedWeekFilter: Int = 0, // 0 = All Days (1..60), 1..9 = Weeks
    val lessonForm: AdminCourseLessonDetail? = null,
    val lessonEditorTab: Int = 0, // 0=Content & Media, 1=Vocabulary, 2=Grammar, 3=Quiz
    val lessonDirty: Boolean = false,
    val message: String? = null,
    val error: String? = null
)

class AdminCoursesViewModel : ViewModel() {

    private val _state = MutableStateFlow(AdminCoursesUiState())
    val state: StateFlow<AdminCoursesUiState> = _state.asStateFlow()

    private var initialLoaded = false
    private var searchJob: Job? = null

    fun loadInitial() {
        if (initialLoaded) return
        initialLoaded = true
        loadCourses()
    }

    fun refresh() {
        val st = _state.value
        when (st.mode) {
            AdminCoursesScreenMode.COURSES -> loadCourses()
            AdminCoursesScreenMode.SYLLABUS -> {
                val cid = st.selectedCourse?.course?.id
                if (!cid.isNullOrBlank()) openCourseSyllabus(cid) else loadCourses()
            }
            AdminCoursesScreenMode.LESSON_EDITOR -> {
                val form = st.lessonForm
                if (form?.id != null) {
                    openEditLesson(form.courseId, form.id)
                }
            }
        }
    }

    fun onSearchQueryChange(query: String) {
        _state.update { it.copy(searchQuery = query) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            delay(280)
            loadCourses()
        }
    }

    fun loadCourses() {
        val search = _state.value.searchQuery
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            AdminCoursesApi.listCourses(search)
                .onSuccess { items ->
                    _state.update { it.copy(loading = false, courses = items) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            loading = false,
                            error = err.toUserFriendlyBackendMessage("Failed to load courses.")
                        )
                    }
                }
        }
    }

    fun createOrUpdateCourse(
        courseId: String?,
        title: String,
        subtitle: String,
        description: String,
        level: String,
        durationDays: Int,
        coverImageUrl: String?,
        isPremium: Boolean,
        isPublished: Boolean,
        onDone: () -> Unit
    ) {
        if (title.trim().length < 2) {
            _state.update { it.copy(error = "Course title must be at least 2 characters.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            val result = if (courseId.isNullOrBlank()) {
                AdminCoursesApi.createCourse(
                    title = title,
                    subtitle = subtitle,
                    description = description,
                    level = level,
                    durationDays = durationDays.coerceIn(1, 365),
                    coverImageUrl = coverImageUrl,
                    isPremium = isPremium,
                    isPublished = isPublished
                ).map { created -> AdminCourseDetail(course = created) }
            } else {
                AdminCoursesApi.updateCourse(
                    courseId = courseId,
                    title = title,
                    subtitle = subtitle,
                    description = description,
                    level = level,
                    durationDays = durationDays.coerceIn(1, 365),
                    coverImageUrl = coverImageUrl,
                    clearCoverImage = coverImageUrl.isNullOrBlank(),
                    isPremium = isPremium,
                    isPublished = isPublished
                )
            }
            result.onSuccess { detail ->
                _state.update { st ->
                    st.copy(
                        saving = false,
                        selectedCourse = if (st.selectedCourse?.course?.id == detail.course.id) detail else st.selectedCourse,
                        message = if (courseId == null) "Course created" else "Course updated"
                    )
                }
                onDone()
                loadCourses()
            }.onFailure { err ->
                _state.update {
                    it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not save course."))
                }
            }
        }
    }

    fun toggleCoursePublish(course: AdminCourseSummary) {
        val next = !course.isPublished
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.updateCourse(courseId = course.id, isPublished = next)
                .onSuccess { detail ->
                    _state.update { st ->
                        st.copy(
                            saving = false,
                            courses = st.courses.map { if (it.id == course.id) detail.course else it },
                            selectedCourse = if (st.selectedCourse?.course?.id == course.id) detail else st.selectedCourse,
                            message = if (next) "Course published" else "Course unpublished"
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not update publish status."))
                    }
                }
        }
    }

    fun deleteCourse(courseId: String) {
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.deleteCourse(courseId)
                .onSuccess {
                    _state.update { st ->
                        st.copy(
                            saving = false,
                            mode = if (st.selectedCourse?.course?.id == courseId) AdminCoursesScreenMode.COURSES else st.mode,
                            selectedCourse = if (st.selectedCourse?.course?.id == courseId) null else st.selectedCourse,
                            courses = st.courses.filterNot { it.id == courseId },
                            message = "Course deleted"
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not delete course."))
                    }
                }
        }
    }

    // ---------- 60-Day Syllabus ----------

    fun openCourseSyllabus(courseId: String) {
        viewModelScope.launch {
            _state.update { it.copy(mode = AdminCoursesScreenMode.SYLLABUS, loading = true, error = null) }
            AdminCoursesApi.getCourseDetail(courseId)
                .onSuccess { detail ->
                    _state.update { it.copy(loading = false, selectedCourse = detail) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(loading = false, error = err.toUserFriendlyBackendMessage("Failed to load 60-day syllabus."))
                    }
                }
        }
    }

    fun closeSyllabus() {
        _state.update {
            it.copy(
                mode = AdminCoursesScreenMode.COURSES,
                selectedCourse = null,
                selectedWeekFilter = 0
            )
        }
        loadCourses()
    }

    fun setWeekFilter(week: Int) {
        _state.update { it.copy(selectedWeekFilter = week) }
    }

    fun seed60DayOutline() {
        val courseId = _state.value.selectedCourse?.course?.id ?: return
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.seed60DaySyllabus(courseId)
                .onSuccess { detail ->
                    val added = detail.createdCount
                    val msg = if (added > 0) "Generated $added missing syllabus days" else "All syllabus days already exist"
                    _state.update { it.copy(saving = false, selectedCourse = detail, message = msg) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not generate 60-day syllabus."))
                    }
                }
        }
    }

    fun toggleLessonPublish(courseId: String, lesson: AdminCourseLessonSummary) {
        val next = !lesson.isPublished
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.toggleLessonPublish(courseId, lesson.id, next)
                .onSuccess {
                    _state.update {
                        it.copy(
                            saving = false,
                            message = if (next) "Day ${lesson.dayNumber} lesson published" else "Day ${lesson.dayNumber} lesson moved to draft"
                        )
                    }
                    openCourseSyllabus(courseId)
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not update lesson status."))
                    }
                }
        }
    }

    fun deleteLesson(courseId: String, lessonId: String) {
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.deleteLesson(courseId, lessonId)
                .onSuccess {
                    _state.update { it.copy(saving = false, message = "Lesson deleted") }
                    openCourseSyllabus(courseId)
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not delete lesson."))
                    }
                }
        }
    }

    // ---------- Lesson Editor ----------

    fun openNewLesson(courseId: String, defaultDayNumber: Int = 1) {
        val existingLessons = _state.value.selectedCourse?.lessons.orEmpty()
        val nextOrder = existingLessons.count { it.dayNumber == defaultDayNumber } + 1
        _state.update {
            it.copy(
                mode = AdminCoursesScreenMode.LESSON_EDITOR,
                lessonEditorTab = 0,
                lessonDirty = false,
                error = null,
                lessonForm = AdminCourseLessonDetail(
                    id = null,
                    courseId = courseId,
                    dayNumber = defaultDayNumber,
                    orderInDay = nextOrder,
                    title = "Day $defaultDayNumber: Spoken English Lesson"
                )
            )
        }
    }

    fun openEditLesson(courseId: String, lessonId: String) {
        viewModelScope.launch {
            _state.update {
                it.copy(
                    mode = AdminCoursesScreenMode.LESSON_EDITOR,
                    lessonEditorTab = 0,
                    loading = true,
                    lessonDirty = false,
                    error = null
                )
            }
            AdminCoursesApi.getLessonDetail(courseId, lessonId)
                .onSuccess { detail ->
                    _state.update { it.copy(loading = false, lessonForm = detail, lessonDirty = false) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(loading = false, error = err.toUserFriendlyBackendMessage("Failed to load lesson."))
                    }
                }
        }
    }

    fun closeLessonEditor() {
        val cid = _state.value.lessonForm?.courseId ?: _state.value.selectedCourse?.course?.id
        _state.update {
            it.copy(
                mode = AdminCoursesScreenMode.SYLLABUS,
                lessonForm = null,
                lessonDirty = false,
                uploadingKind = null
            )
        }
        if (!cid.isNullOrBlank()) {
            openCourseSyllabus(cid)
        }
    }

    fun setLessonEditorTab(tab: Int) {
        _state.update { it.copy(lessonEditorTab = tab) }
    }

    fun updateLessonForm(transform: (AdminCourseLessonDetail) -> AdminCourseLessonDetail) {
        _state.update { st ->
            val current = st.lessonForm ?: return@update st
            st.copy(lessonForm = transform(current), lessonDirty = true)
        }
    }

    fun addVocabularyRow() = updateLessonForm { f ->
        f.copy(vocabularyItems = f.vocabularyItems + AdminCourseVocabItem())
    }

    fun removeVocabularyRow(key: String) = updateLessonForm { f ->
        f.copy(vocabularyItems = f.vocabularyItems.filterNot { it.key == key })
    }

    fun addGrammarExample() = updateLessonForm { f ->
        f.copy(
            grammarTopic = f.grammarTopic.copy(
                examples = f.grammarTopic.examples + AdminCourseGrammarExample()
            )
        )
    }

    fun removeGrammarExample(key: String) = updateLessonForm { f ->
        f.copy(
            grammarTopic = f.grammarTopic.copy(
                examples = f.grammarTopic.examples.filterNot { it.key == key }
            )
        )
    }

    fun addQuizQuestion(type: String = "mcq") = updateLessonForm { f ->
        val q = when (type) {
            "true_false" -> AdminCourseQuizQuestion(
                type = "true_false",
                options = listOf("True", "False"),
                correctAnswer = "True"
            )
            "short_answer" -> AdminCourseQuizQuestion(
                type = "short_answer",
                options = emptyList(),
                correctAnswer = ""
            )
            else -> AdminCourseQuizQuestion(
                type = "mcq",
                options = listOf("Option A", "Option B", "Option C", "Option D"),
                correctAnswer = "Option A"
            )
        }
        f.copy(quizQuestions = f.quizQuestions + q)
    }

    fun removeQuizQuestion(questionId: String) = updateLessonForm { f ->
        f.copy(quizQuestions = f.quizQuestions.filterNot { it.questionId == questionId })
    }

    fun uploadLessonMedia(resolver: ContentResolver, uri: Uri, kind: String) {
        if (_state.value.uploadingKind != null) return
        viewModelScope.launch {
            _state.update { it.copy(uploadingKind = kind, error = null) }
            AdminCoursesApi.uploadLessonMediaFromUri(resolver, uri, kind)
                .onSuccess { attachment ->
                    _state.update { st ->
                        val current = st.lessonForm ?: return@update st.copy(uploadingKind = null)
                        st.copy(
                            uploadingKind = null,
                            lessonForm = current.copy(attachments = current.attachments + attachment),
                            lessonDirty = true,
                            message = "${kind.uppercase()} uploaded and attached"
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            uploadingKind = null,
                            error = err.toUserFriendlyBackendMessage("Failed to upload ${kind.uppercase()} file.")
                        )
                    }
                }
        }
    }

    fun addExternalAttachment(type: String, title: String, url: String) {
        val cleanUrl = url.trim()
        if (!cleanUrl.startsWith("https://") && !cleanUrl.startsWith("http://")) {
            _state.update { it.copy(error = "Enter a valid http:// or https:// media URL.") }
            return
        }
        val attachment = AdminCourseAttachment(
            attachmentId = UUID.randomUUID().toString().take(12),
            type = type,
            title = title.trim().ifBlank { "${type.uppercase()} Resource" },
            url = cleanUrl
        )
        updateLessonForm { f -> f.copy(attachments = f.attachments + attachment) }
        _state.update { it.copy(message = "Media attachment added") }
    }

    fun removeAttachment(attachmentId: String) = updateLessonForm { f ->
        f.copy(attachments = f.attachments.filterNot { it.attachmentId == attachmentId })
    }

    fun saveLesson() {
        val form = _state.value.lessonForm ?: return
        if (form.title.trim().length < 2) {
            _state.update { it.copy(error = "Lesson title must be at least 2 characters.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            AdminCoursesApi.saveLesson(form)
                .onSuccess { saved ->
                    _state.update {
                        it.copy(
                            saving = false,
                            lessonForm = saved,
                            lessonDirty = false,
                            message = "Lesson saved"
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(saving = false, error = err.toUserFriendlyBackendMessage("Could not save lesson."))
                    }
                }
        }
    }

    fun clearBanner() {
        _state.update { it.copy(message = null, error = null) }
    }
}
