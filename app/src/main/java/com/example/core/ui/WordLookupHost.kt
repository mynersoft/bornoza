package com.example.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.example.core.audio.VocabAudioPlayer
import com.example.data.repository.ReadingRepository
import com.example.feature.reading.WordPopupState
import com.example.feature.reading.ui.WordPopupSheet
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Reusable word-meaning lookup controller wrapping ReadingRepository + WordPopupSheet
 * so any screen (Vocabulary, Patterns, Chat, Courses, Community) shares the same lookup sheet.
 */
class SharedWordLookupController(
    private val repo: ReadingRepository,
    private val scope: CoroutineScope,
    private val player: VocabAudioPlayer
) {
    var popupState by mutableStateOf(WordPopupState())
        private set

    private var requestSeq = 0

    fun lookup(rawWord: String, passageId: String? = null) {
        val cleaned = rawWord.trim()
            .replace(Regex("^[^a-zA-Z]+|[^a-zA-Z'’-]+$"), "")
        if (cleaned.isBlank()) return

        val reqId = ++requestSeq
        popupState = WordPopupState(
            isVisible = true,
            word = cleaned,
            isLoading = true
        )
        scope.launch {
            repo.lookupWord(word = cleaned, passageId = passageId)
                .onSuccess { res ->
                    if (reqId != requestSeq) return@onSuccess
                    popupState = popupState.copy(
                        isLoading = false,
                        lookup = res,
                        savedDone = res.inUserVocabulary,
                        error = null
                    )
                }
                .onFailure { err ->
                    if (reqId != requestSeq) return@onFailure
                    popupState = popupState.copy(
                        isLoading = false,
                        error = err.message ?: "Lookup unavailable right now."
                    )
                }
        }
    }

    fun speakCurrent() {
        val target = popupState.lookup?.word?.takeIf { it.isNotBlank() } ?: popupState.word
        if (target.isNotBlank()) player.play(target)
    }

    fun saveCurrentWord() {
        val cur = popupState
        val info = cur.lookup ?: return
        if (cur.isSaving || cur.savedDone || info.word.isBlank()) return
        popupState = cur.copy(isSaving = true, error = null, message = null)
        scope.launch {
            repo.saveWordToVocabulary(
                word = info.word,
                passageId = null,
                meaningBn = info.meaningBn,
                pronunciation = info.pronunciation,
                partOfSpeech = info.partOfSpeech,
                example = info.example
            ).onSuccess {
                popupState = popupState.copy(
                    isSaving = false,
                    savedDone = true,
                    message = "\"${info.word}\" saved to your bookmarks!"
                )
            }.onFailure { err ->
                popupState = popupState.copy(
                    isSaving = false,
                    error = err.message ?: "Could not save word."
                )
            }
        }
    }

    fun dismiss() {
        requestSeq++
        popupState = WordPopupState()
    }
}

@Composable
fun rememberSharedWordLookupController(): SharedWordLookupController {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val repo = remember(context) { ReadingRepository(context.applicationContext) }
    val player = remember(context) { VocabAudioPlayer(context.applicationContext) }
    DisposableEffect(player) {
        onDispose { player.release() }
    }
    return remember(repo, scope, player) {
        SharedWordLookupController(repo = repo, scope = scope, player = player)
    }
}

@Composable
fun SharedWordLookupSheetHost(controller: SharedWordLookupController) {
    WordPopupSheet(
        state = controller.popupState,
        onListenWord = { controller.speakCurrent() },
        onSaveToVocabulary = { controller.saveCurrentWord() },
        onDismiss = { controller.dismiss() }
    )
}
