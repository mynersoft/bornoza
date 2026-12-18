package com.example.feature.call.engine

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallProviderType
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.CallSignalMessage
import com.example.domain.model.CallTransportSession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONObject
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera1Enumerator
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraEnumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RendererCommon
import org.webrtc.RtpParameters
import org.webrtc.RtpReceiver
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Zero-cost ($0) Peer-to-Peer WebRTC Mesh Engine using free public STUN servers,
 * DataChannel control fast-path ("bye" / mute sync), adaptive bitrate tuning,
 * and backend HTTP/MongoDB signaling.
 */
class WebRtcMeshCallEngine(
    private val appContext: Context
) : CallEngine {

    override val providerType: CallProviderType = CallProviderType.FREE_P2P

    private val _state = MutableStateFlow(CallEngineState())
    override val state: StateFlow<CallEngineState> = _state.asStateFlow()

    private val _remoteByePeerIds = MutableSharedFlow<String>(extraBufferCapacity = 16)
    override val remoteByePeerIds: Flow<String> = _remoteByePeerIds.asSharedFlow()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val audioRouter = CallAudioRouter(appContext)
    private val released = AtomicBoolean(false)

    private var eglBase: EglBase? = null
    private var factory: PeerConnectionFactory? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var videoCapturer: CameraVideoCapturer? = null
    private var videoSource: VideoSource? = null
    private var localVideoTrack: VideoTrack? = null
    private var audioSource: AudioSource? = null
    private var localAudioTrack: AudioTrack? = null
    private var isCapturingVideo: Boolean = false
    private var currentCameraName: String? = null
    private var usingCamera2Enumerator: Boolean = true
    private val cameraSwitchInFlight = AtomicBoolean(false)

    private var signalingBridge: CallSignalingBridge? = null
    private var rtcIceServers: List<PeerConnection.IceServer> = emptyList()
    private var selfUserId: String = ""
    private var currentMode: CallMode = CallMode.GROUP_PUBLIC

    private val peerConnections = ConcurrentHashMap<String, PeerConnection>()
    private val controlChannels = ConcurrentHashMap<String, DataChannel>()
    private val remoteVideoTracks = ConcurrentHashMap<String, VideoTrack>()
    private val remoteDescReady = ConcurrentHashMap<String, Boolean>()
    private val pendingRemoteIce = ConcurrentHashMap<String, MutableList<IceCandidate>>()
    private val localOfferCreated = ConcurrentHashMap<String, Boolean>()
    private val iceRestartInFlight = ConcurrentHashMap<String, Boolean>()

    override suspend fun startSession(
        room: CallRoomSummary,
        transport: CallTransportSession,
        signaling: CallSignalingBridge,
        audioMuted: Boolean,
        videoEnabled: Boolean
    ) {
        if (released.get()) return
        signalingBridge = signaling
        selfUserId = room.selfUserId
        currentMode = room.mode

        _state.update {
            it.copy(
                phase = if (room.mode.isOneOnOne && room.status == "ringing" && room.participantCount <= 1) {
                    CallConnectionPhase.RINGING
                } else {
                    CallConnectionPhase.CONNECTING
                },
                providerType = transport.provider,
                providerLabel = transport.providerLabel,
                localAudioMuted = audioMuted,
                localVideoEnabled = videoEnabled,
                isSpeakerphone = videoEnabled,
                errorMessage = null
            )
        }

        rtcIceServers = transport.iceServers.mapNotNull { server ->
            if (server.urls.isEmpty()) return@mapNotNull null
            val builder = PeerConnection.IceServer.builder(server.urls)
            if (!server.username.isNullOrBlank()) builder.setUsername(server.username)
            if (!server.credential.isNullOrBlank()) builder.setPassword(server.credential)
            builder.createIceServer()
        }.ifEmpty {
            listOf(
                PeerConnection.IceServer.builder(
                    listOf(
                        "stun:stun.l.google.com:19302",
                        "stun:stun1.l.google.com:19302",
                        "stun:stun2.l.google.com:19302"
                    )
                ).createIceServer(),
                PeerConnection.IceServer.builder("stun:stun.cloudflare.com:3478").createIceServer()
            )
        }

        initializeMediaPipeline(audioMuted = audioMuted, videoEnabled = videoEnabled)
        audioRouter.start(speakerOn = videoEnabled)
        syncParticipants(room.participants, selfUserId)
    }

    private fun initializeMediaPipeline(audioMuted: Boolean, videoEnabled: Boolean) {
        if (factory != null) return
        ensureFactoryInitialized(appContext)
        val egl = EglBase.create()
        eglBase = egl

        val encoderFactory = DefaultVideoEncoderFactory(egl.eglBaseContext, true, true)
        val decoderFactory = DefaultVideoDecoderFactory(egl.eglBaseContext)
        val pcFactory = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(encoderFactory)
            .setVideoDecoderFactory(decoderFactory)
            .createPeerConnectionFactory()
        factory = pcFactory

        val hasAudioPerm = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (hasAudioPerm) {
            val audioConstraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googHighpassFilter", "true"))
            }
            audioSource = pcFactory.createAudioSource(audioConstraints)
            localAudioTrack = pcFactory.createAudioTrack("ENGAI_AUDIO_${System.currentTimeMillis()}", audioSource)?.apply {
                setEnabled(!audioMuted)
            }
        }

        if (videoEnabled) {
            ensureCameraTrackStarted()
        }
    }

    private fun ensureCameraTrackStarted(): Boolean {
        val pcFactory = factory ?: return false
        val egl = eglBase ?: return false
        val hasCameraPerm = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasCameraPerm) return false

        val existingTrack = localVideoTrack
        val existingCapturer = videoCapturer
        if (existingTrack != null && existingCapturer != null) {
            if (!isCapturingVideo) {
                runCatching { existingCapturer.startCapture(640, 480, 24) }
                isCapturingVideo = true
            }
            existingTrack.setEnabled(true)
            _state.update {
                it.copy(
                    hasCameraCapture = true,
                    remoteStreamsVersion = it.remoteStreamsVersion + 1
                )
            }
            return true
        }

        val created = createCameraCapturer(preferFront = _state.value.isFrontCamera) ?: return false
        videoCapturer = created.capturer
        currentCameraName = created.cameraName
        usingCamera2Enumerator = created.isCamera2
        val helper = SurfaceTextureHelper.create("EngAiCapture", egl.eglBaseContext)
        surfaceTextureHelper = helper
        val vSource = pcFactory.createVideoSource(created.capturer.isScreencast)
        videoSource = vSource
        created.capturer.initialize(helper, appContext, vSource.capturerObserver)
        runCatching { created.capturer.startCapture(640, 480, 24) }
        isCapturingVideo = true
        val track = pcFactory.createVideoTrack("ENGAI_VIDEO_${System.currentTimeMillis()}", vSource)?.apply {
            setEnabled(true)
        } ?: return false
        localVideoTrack = track

        val streamIds = listOf("engai_stream")
        peerConnections.forEach { (peerId, pc) ->
            val existingVideoSender = pc.senders.firstOrNull { it.track()?.kind() == "video" }
            if (existingVideoSender != null) {
                runCatching { existingVideoSender.setTrack(track, false) }
                tunePeerSenders(pc)
            } else {
                runCatching { pc.addTrack(track, streamIds) }
                tunePeerSenders(pc)
                createAndSendOffer(peerId, pc, signalType = "renegotiate", iceRestart = false)
            }
        }

        _state.update {
            it.copy(
                hasCameraCapture = true,
                isFrontCamera = created.isFront,
                remoteStreamsVersion = it.remoteStreamsVersion + 1
            )
        }
        return true
    }

    private data class CreatedCapturer(
        val capturer: CameraVideoCapturer,
        val cameraName: String,
        val isFront: Boolean,
        val isCamera2: Boolean
    )

    private fun createCameraCapturer(
        preferFront: Boolean,
        preferCamera2: Boolean = Camera2Enumerator.isSupported(appContext)
    ): CreatedCapturer? {
        val enumeratorOrder: List<Pair<CameraEnumerator, Boolean>> = if (preferCamera2) {
            listOf(Camera2Enumerator(appContext) to true, Camera1Enumerator(true) to false)
        } else {
            listOf(Camera1Enumerator(true) to false, Camera2Enumerator(appContext) to true)
        }

        for ((enumerator, isCamera2) in enumeratorOrder) {
            val names = runCatching { enumerator.deviceNames.toList() }.getOrDefault(emptyList())
            val picked = selectCameraName(
                deviceNames = names,
                preferFront = preferFront,
                isFrontFacing = { enumerator.isFrontFacing(it) },
                isBackFacing = { enumerator.isBackFacing(it) }
            ) ?: continue
            val capturer = runCatching { enumerator.createCapturer(picked, null) }.getOrNull() ?: continue
            val actualIsFront = runCatching { enumerator.isFrontFacing(picked) }.getOrDefault(preferFront)
            return CreatedCapturer(
                capturer = capturer,
                cameraName = picked,
                isFront = actualIsFront,
                isCamera2 = isCamera2
            )
        }
        return null
    }

    override fun syncParticipants(participants: List<CallParticipantSummary>, selfUserId: String) {
        if (released.get() || factory == null) return
        if (selfUserId.isNotBlank()) {
            this.selfUserId = selfUserId
        }
        val effectiveSelf = this.selfUserId
        val remoteIds = participants.map { it.userId }.filter { it.isNotBlank() && it != effectiveSelf }.toSet()

        // Close stale peer connections for users who left
        val currentPeers = peerConnections.keys.toList()
        for (peerId in currentPeers) {
            if (!remoteIds.contains(peerId)) {
                closePeer(peerId)
            }
        }

        // Open peer connections for newly joined participants
        for (peerId in remoteIds) {
            val pc = getOrCreatePeerConnection(peerId) ?: continue
            // Deterministic polite-offer rule prevents glare in both 1-to-1 and N-way mesh:
            // lexicographically smaller userId initiates the SDP offer.
            val shouldInitiateOffer = effectiveSelf.isNotBlank() && effectiveSelf < peerId
            if (shouldInitiateOffer && localOfferCreated.putIfAbsent(peerId, true) == null) {
                createAndSendOffer(peerId, pc)
            }
        }

        _state.update { cur ->
            val phase = when {
                remoteIds.isEmpty() && currentMode.isOneOnOne && cur.phase == CallConnectionPhase.RINGING ->
                    CallConnectionPhase.RINGING
                cur.peerConnectionStates.values.any { st -> st == "CONNECTED" || st == "COMPLETED" } ->
                    CallConnectionPhase.CONNECTED
                remoteIds.isNotEmpty() ->
                    CallConnectionPhase.CONNECTING
                cur.phase == CallConnectionPhase.CONNECTED ->
                    CallConnectionPhase.CONNECTING
                else -> cur.phase
            }
            cur.copy(phase = phase)
        }
    }

    private fun getOrCreatePeerConnection(peerId: String): PeerConnection? {
        peerConnections[peerId]?.let { return it }
        val pcFactory = factory ?: return null

        val rtcConfig = PeerConnection.RTCConfiguration(rtcIceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
            iceCandidatePoolSize = 4
        }

        val observer = object : PeerConnection.Observer {
            override fun onSignalingChange(newState: PeerConnection.SignalingState?) {}

            override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {
                val label = newState?.name ?: return
                if (newState == PeerConnection.IceConnectionState.CONNECTED ||
                    newState == PeerConnection.IceConnectionState.COMPLETED
                ) {
                    iceRestartInFlight.remove(peerId)
                    peerConnections[peerId]?.let { tunePeerSenders(it) }
                } else if (newState == PeerConnection.IceConnectionState.FAILED &&
                    selfUserId.isNotBlank() &&
                    selfUserId < peerId &&
                    iceRestartInFlight.putIfAbsent(peerId, true) == null
                ) {
                    peerConnections[peerId]?.let { pc ->
                        createAndSendOffer(peerId, pc, signalType = "renegotiate", iceRestart = true)
                    }
                }
                _state.update { cur ->
                    val nextMap = cur.peerConnectionStates + (peerId to label)
                    val anyConnected = nextMap.values.any { it == "CONNECTED" || it == "COMPLETED" }
                    val nextPhase = when {
                        anyConnected -> CallConnectionPhase.CONNECTED
                        cur.phase == CallConnectionPhase.CONNECTED -> CallConnectionPhase.CONNECTING
                        else -> cur.phase
                    }
                    cur.copy(
                        peerConnectionStates = nextMap,
                        phase = nextPhase
                    )
                }
            }

            override fun onIceConnectionReceivingChange(receiving: Boolean) {}

            override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {}

            override fun onIceCandidate(candidate: IceCandidate?) {
                val ice = candidate ?: return
                val payload = JSONObject()
                    .put("sdpMid", ice.sdpMid ?: "")
                    .put("sdpMLineIndex", ice.sdpMLineIndex)
                    .put("candidate", ice.sdp)
                    .toString()
                scope.launch {
                    runCatching {
                        signalingBridge?.sendSignal(peerId, "ice", payload)
                    }
                }
            }

            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}

            override fun onAddStream(stream: MediaStream?) {
                val track = stream?.videoTracks?.firstOrNull() ?: return
                registerRemoteVideoTrack(peerId, track)
            }

            override fun onRemoveStream(stream: MediaStream?) {
                remoteVideoTracks.remove(peerId)
                _state.update {
                    it.copy(
                        remoteVideoAvailable = remoteVideoTracks.keys.toSet(),
                        remoteStreamsVersion = it.remoteStreamsVersion + 1
                    )
                }
            }

            override fun onDataChannel(dc: DataChannel?) {
                if (dc != null) {
                    wireControlDataChannel(peerId, dc)
                }
            }

            override fun onRenegotiationNeeded() {}

            override fun onAddTrack(receiver: RtpReceiver?, mediaStreams: Array<out MediaStream>?) {
                val track = receiver?.track() as? VideoTrack ?: return
                registerRemoteVideoTrack(peerId, track)
            }

            override fun onTrack(transceiver: RtpTransceiver?) {
                val track = transceiver?.receiver?.track() as? VideoTrack ?: return
                registerRemoteVideoTrack(peerId, track)
            }
        }

        val pc = pcFactory.createPeerConnection(rtcConfig, observer) ?: return null
        val streamIds = listOf("engai_stream")
        localAudioTrack?.let { pc.addTrack(it, streamIds) }
        localVideoTrack?.let { pc.addTrack(it, streamIds) }
        tunePeerSenders(pc)

        if (selfUserId.isNotBlank() && selfUserId < peerId) {
            runCatching {
                val init = DataChannel.Init().apply { ordered = true }
                pc.createDataChannel("control", init)?.let { dc ->
                    wireControlDataChannel(peerId, dc)
                }
            }
        }

        peerConnections[peerId] = pc
        return pc
    }

    private fun wireControlDataChannel(peerId: String, dc: DataChannel) {
        controlChannels[peerId] = dc
        dc.registerObserver(object : DataChannel.Observer {
            override fun onBufferedAmountChange(previousAmount: Long) {}

            override fun onStateChange() {
                if (dc.state() == DataChannel.State.OPEN) {
                    sendControlMessageToPeer(
                        dc,
                        JSONObject()
                            .put("type", "media")
                            .put("audioMuted", _state.value.localAudioMuted)
                            .put("videoEnabled", _state.value.localVideoEnabled)
                    )
                } else if (dc.state() == DataChannel.State.CLOSED) {
                    if (controlChannels[peerId] === dc) {
                        controlChannels.remove(peerId)
                    }
                }
            }

            override fun onMessage(buffer: DataChannel.Buffer?) {
                val buf = buffer?.data ?: return
                val bytes = ByteArray(buf.remaining())
                buf.get(bytes)
                val msg = runCatching { JSONObject(String(bytes, Charsets.UTF_8)) }.getOrNull() ?: return
                when (msg.optString("type").lowercase()) {
                    "bye" -> {
                        closePeer(peerId)
                        _remoteByePeerIds.tryEmit(peerId)
                    }
                }
            }
        })
    }

    private fun sendControlMessageToPeer(dc: DataChannel, json: JSONObject) {
        if (dc.state() != DataChannel.State.OPEN) return
        runCatching {
            val bytes = json.toString().toByteArray(Charsets.UTF_8)
            dc.send(DataChannel.Buffer(ByteBuffer.wrap(bytes), false))
        }
    }

    private fun broadcastControlMessage(json: JSONObject) {
        controlChannels.values.forEach { dc ->
            sendControlMessageToPeer(dc, json)
        }
    }

    private fun tunePeerSenders(pc: PeerConnection) {
        pc.senders.forEach { sender ->
            val kind = sender.track()?.kind() ?: return@forEach
            runCatching {
                val params = sender.parameters
                if (kind == "video") {
                    params.degradationPreference = RtpParameters.DegradationPreference.MAINTAIN_FRAMERATE
                    params.encodings.forEach { enc ->
                        enc.maxBitrateBps = 750_000
                        enc.maxFramerate = 30
                    }
                } else if (kind == "audio") {
                    params.encodings.forEach { enc ->
                        enc.maxBitrateBps = 64_000
                    }
                }
                sender.parameters = params
            }
        }
    }

    private fun registerRemoteVideoTrack(peerId: String, track: VideoTrack) {
        remoteVideoTracks[peerId] = track
        _state.update {
            it.copy(
                phase = CallConnectionPhase.CONNECTED,
                remoteVideoAvailable = remoteVideoTracks.keys.toSet(),
                remoteStreamsVersion = it.remoteStreamsVersion + 1
            )
        }
    }

    private fun createAndSendOffer(
        peerId: String,
        pc: PeerConnection,
        signalType: String = "offer",
        iceRestart: Boolean = false
    ) {
        val constraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
            if (iceRestart) {
                mandatory.add(MediaConstraints.KeyValuePair("IceRestart", "true"))
            }
        }
        pc.createOffer(object : SimpleSdpObserver("createOffer") {
            override fun onCreateSuccess(desc: SessionDescription?) {
                val sdp = desc ?: return
                pc.setLocalDescription(SimpleSdpObserver("setLocalOffer") {
                    tunePeerSenders(pc)
                    val payload = JSONObject()
                        .put("type", sdp.type.canonicalForm())
                        .put("sdp", sdp.description)
                        .toString()
                    scope.launch {
                        runCatching { signalingBridge?.sendSignal(peerId, signalType, payload) }
                    }
                }, sdp)
            }
        }, constraints)
    }

    override suspend fun handleSignal(signal: CallSignalMessage) {
        if (released.get() || factory == null) return
        val peerId = signal.fromUserId
        if (peerId.isBlank() || peerId == selfUserId) return

        when (signal.type.lowercase()) {
            "bye" -> {
                closePeer(peerId)
                _remoteByePeerIds.tryEmit(peerId)
            }

            "offer", "renegotiate" -> {
                val json = runCatching { JSONObject(signal.payload) }.getOrNull() ?: return
                val sdpText = json.optString("sdp").takeIf { it.isNotBlank() } ?: return
                val pc = getOrCreatePeerConnection(peerId) ?: return
                if (pc.signalingState() != PeerConnection.SignalingState.STABLE) {
                    val polite = selfUserId.isNotBlank() && selfUserId > peerId
                    if (!polite) return
                    runCatching {
                        pc.setLocalDescription(
                            SimpleSdpObserver("rollback"),
                            SessionDescription(SessionDescription.Type.ROLLBACK, "")
                        )
                    }
                }
                val remoteDesc = SessionDescription(SessionDescription.Type.OFFER, sdpText)
                pc.setRemoteDescription(SimpleSdpObserver("setRemoteOffer") {
                    remoteDescReady[peerId] = true
                    drainPendingIce(peerId, pc)
                    val constraints = MediaConstraints().apply {
                        mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
                        mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
                    }
                    pc.createAnswer(object : SimpleSdpObserver("createAnswer") {
                        override fun onCreateSuccess(desc: SessionDescription?) {
                            val ans = desc ?: return
                            pc.setLocalDescription(SimpleSdpObserver("setLocalAnswer") {
                                tunePeerSenders(pc)
                                val payload = JSONObject()
                                    .put("type", ans.type.canonicalForm())
                                    .put("sdp", ans.description)
                                    .toString()
                                scope.launch {
                                    runCatching { signalingBridge?.sendSignal(peerId, "answer", payload) }
                                }
                            }, ans)
                        }
                    }, constraints)
                }, remoteDesc)
            }

            "answer" -> {
                val json = runCatching { JSONObject(signal.payload) }.getOrNull() ?: return
                val sdpText = json.optString("sdp").takeIf { it.isNotBlank() } ?: return
                val pc = peerConnections[peerId] ?: return
                if (pc.signalingState() == PeerConnection.SignalingState.STABLE) return
                val remoteDesc = SessionDescription(SessionDescription.Type.ANSWER, sdpText)
                pc.setRemoteDescription(SimpleSdpObserver("setRemoteAnswer") {
                    remoteDescReady[peerId] = true
                    drainPendingIce(peerId, pc)
                }, remoteDesc)
            }

            "ice" -> {
                val json = runCatching { JSONObject(signal.payload) }.getOrNull() ?: return
                val candidate = json.optString("candidate").takeIf { it.isNotBlank() } ?: return
                val sdpMid = json.optString("sdpMid")
                val sdpMLineIndex = json.optInt("sdpMLineIndex", 0)
                val ice = IceCandidate(sdpMid, sdpMLineIndex, candidate)
                val pc = getOrCreatePeerConnection(peerId) ?: return
                if (remoteDescReady[peerId] == true) {
                    runCatching { pc.addIceCandidate(ice) }
                } else {
                    val queue = pendingRemoteIce.getOrPut(peerId) { mutableListOf() }
                    synchronized(queue) { queue.add(ice) }
                }
            }
        }
    }

    private fun drainPendingIce(peerId: String, pc: PeerConnection) {
        val queue = pendingRemoteIce.remove(peerId) ?: return
        synchronized(queue) {
            queue.forEach { candidate ->
                runCatching { pc.addIceCandidate(candidate) }
            }
            queue.clear()
        }
    }

    private fun closePeer(peerId: String) {
        controlChannels.remove(peerId)?.let { dc ->
            runCatching { dc.unregisterObserver() }
            runCatching { dc.close() }
        }
        remoteVideoTracks.remove(peerId)
        remoteDescReady.remove(peerId)
        pendingRemoteIce.remove(peerId)
        localOfferCreated.remove(peerId)
        iceRestartInFlight.remove(peerId)
        peerConnections.remove(peerId)?.let { pc ->
            runCatching { pc.close() }
            runCatching { pc.dispose() }
        }
        _state.update {
            val nextStates = it.peerConnectionStates - peerId
            val anyConnected = nextStates.values.any { st -> st == "CONNECTED" || st == "COMPLETED" }
            it.copy(
                remoteVideoAvailable = remoteVideoTracks.keys.toSet(),
                peerConnectionStates = nextStates,
                phase = if (!anyConnected && it.phase == CallConnectionPhase.CONNECTED) {
                    CallConnectionPhase.CONNECTING
                } else {
                    it.phase
                },
                remoteStreamsVersion = it.remoteStreamsVersion + 1
            )
        }
    }

    override fun setMicMuted(muted: Boolean) {
        localAudioTrack?.setEnabled(!muted)
        _state.update { it.copy(localAudioMuted = muted) }
        broadcastControlMessage(
            JSONObject()
                .put("type", "media")
                .put("audioMuted", muted)
                .put("videoEnabled", _state.value.localVideoEnabled)
        )
    }

    override fun setVideoEnabled(enabled: Boolean) {
        if (enabled) {
            val ok = ensureCameraTrackStarted()
            if (!ok) {
                _state.update {
                    it.copy(
                        localVideoEnabled = false,
                        errorMessage = "Camera permission is required for video."
                    )
                }
                return
            }
            localVideoTrack?.setEnabled(true)
        } else {
            localVideoTrack?.setEnabled(false)
            if (isCapturingVideo) {
                runCatching { videoCapturer?.stopCapture() }
                isCapturingVideo = false
            }
        }
        _state.update {
            it.copy(
                localVideoEnabled = enabled,
                remoteStreamsVersion = it.remoteStreamsVersion + 1
            )
        }
        broadcastControlMessage(
            JSONObject()
                .put("type", "media")
                .put("audioMuted", _state.value.localAudioMuted)
                .put("videoEnabled", enabled)
        )
    }

    override fun switchCamera() {
        if (released.get()) return
        val desiredFront = !_state.value.isFrontCamera
        val capturer = videoCapturer
        if (capturer == null || !isCapturingVideo) {
            _state.update { it.copy(isFrontCamera = desiredFront) }
            if (_state.value.localVideoEnabled && videoCapturer == null) {
                ensureCameraTrackStarted()
            }
            return
        }
        if (!cameraSwitchInFlight.compareAndSet(false, true)) return

        val enumerator: CameraEnumerator = if (usingCamera2Enumerator) {
            Camera2Enumerator(appContext)
        } else {
            Camera1Enumerator(true)
        }
        val names = runCatching { enumerator.deviceNames.toList() }.getOrDefault(emptyList())
        val targetName = selectOppositeCameraName(
            deviceNames = names,
            currentName = currentCameraName,
            targetFront = desiredFront,
            isFrontFacing = { enumerator.isFrontFacing(it) },
            isBackFacing = { enumerator.isBackFacing(it) }
        )

        if (targetName == null) {
            // Current enumerator could not find an opposite camera; try rebuilding via fallback enumerator
            scope.launch(Dispatchers.Main) {
                try {
                    rebuildCapturerForFacing(desiredFront, preferCamera2 = !usingCamera2Enumerator)
                } finally {
                    cameraSwitchInFlight.set(false)
                }
            }
            return
        }

        val handler = object : CameraVideoCapturer.CameraSwitchHandler {
            override fun onCameraSwitchDone(isFront: Boolean) {
                currentCameraName = targetName
                val resolvedFront = runCatching { enumerator.isFrontFacing(targetName) }.getOrDefault(isFront)
                _state.update {
                    it.copy(
                        isFrontCamera = resolvedFront,
                        remoteStreamsVersion = it.remoteStreamsVersion + 1
                    )
                }
                cameraSwitchInFlight.set(false)
            }

            override fun onCameraSwitchError(errorDescription: String?) {
                Log.w(TAG, "Camera switch error ($targetName): $errorDescription — rebuilding capturer")
                scope.launch(Dispatchers.Main) {
                    try {
                        rebuildCapturerForFacing(desiredFront, preferCamera2 = !usingCamera2Enumerator)
                    } finally {
                        cameraSwitchInFlight.set(false)
                    }
                }
            }
        }

        runCatching {
            capturer.switchCamera(handler, targetName)
        }.onFailure { err ->
            Log.w(TAG, "switchCamera(handler, targetName) threw: ${err.message}", err)
            scope.launch(Dispatchers.Main) {
                try {
                    rebuildCapturerForFacing(desiredFront, preferCamera2 = !usingCamera2Enumerator)
                } finally {
                    cameraSwitchInFlight.set(false)
                }
            }
        }
    }

    private fun rebuildCapturerForFacing(targetFront: Boolean, preferCamera2: Boolean) {
        if (released.get()) return
        val egl = eglBase ?: return
        val vSource = videoSource ?: return
        val next = createCameraCapturer(preferFront = targetFront, preferCamera2 = preferCamera2) ?: return

        if (isCapturingVideo) {
            runCatching { videoCapturer?.stopCapture() }
            isCapturingVideo = false
        }
        runCatching { videoCapturer?.dispose() }
        videoCapturer = null
        runCatching { surfaceTextureHelper?.dispose() }
        surfaceTextureHelper = null

        val helper = SurfaceTextureHelper.create("EngAiCapture", egl.eglBaseContext)
        surfaceTextureHelper = helper
        videoCapturer = next.capturer
        currentCameraName = next.cameraName
        usingCamera2Enumerator = next.isCamera2
        next.capturer.initialize(helper, appContext, vSource.capturerObserver)
        runCatching { next.capturer.startCapture(640, 480, 24) }
        isCapturingVideo = true
        _state.update {
            it.copy(
                hasCameraCapture = true,
                isFrontCamera = next.isFront,
                remoteStreamsVersion = it.remoteStreamsVersion + 1
            )
        }
    }

    override fun setSpeakerphone(enabled: Boolean) {
        audioRouter.setSpeakerphone(enabled)
        _state.update { it.copy(isSpeakerphone = enabled) }
    }

    override fun notifyLocalEnding() {
        broadcastControlMessage(JSONObject().put("type", "bye"))
    }

    @Composable
    override fun LocalVideoSurface(
        modifier: Modifier,
        isFloatingOverlay: Boolean,
        isMediaOverlay: Boolean
    ) {
        val egl = eglBase ?: return
        val track = localVideoTrack ?: return
        val engState by state.collectAsState()
        val isFront = engState.isFrontCamera
        key(track, isFloatingOverlay, isMediaOverlay) {
            WebRtcVideoView(
                eglContext = egl.eglBaseContext,
                videoTrack = track,
                mirror = isFront,
                isOverlay = isMediaOverlay,
                isFloatingOverlay = isFloatingOverlay,
                modifier = modifier
            )
        }
    }

    @Composable
    override fun RemoteVideoSurface(
        userId: String,
        modifier: Modifier,
        isFloatingOverlay: Boolean,
        isMediaOverlay: Boolean
    ) {
        val egl = eglBase ?: return
        val track = remoteVideoTracks[userId] ?: return
        key(userId, track, isFloatingOverlay, isMediaOverlay) {
            WebRtcVideoView(
                eglContext = egl.eglBaseContext,
                videoTrack = track,
                mirror = false,
                isOverlay = isMediaOverlay,
                isFloatingOverlay = isFloatingOverlay,
                modifier = modifier
            )
        }
    }

    override fun release() {
        if (!released.compareAndSet(false, true)) return
        notifyLocalEnding()
        _state.update { it.copy(phase = CallConnectionPhase.ENDED) }
        peerConnections.keys.toList().forEach { closePeer(it) }
        controlChannels.clear()
        if (isCapturingVideo) {
            runCatching { videoCapturer?.stopCapture() }
            isCapturingVideo = false
        }
        runCatching { videoCapturer?.dispose() }
        videoCapturer = null
        runCatching { localVideoTrack?.dispose() }
        localVideoTrack = null
        runCatching { videoSource?.dispose() }
        videoSource = null
        runCatching { localAudioTrack?.dispose() }
        localAudioTrack = null
        runCatching { audioSource?.dispose() }
        audioSource = null
        runCatching { surfaceTextureHelper?.dispose() }
        surfaceTextureHelper = null
        runCatching { factory?.dispose() }
        factory = null
        runCatching { eglBase?.release() }
        eglBase = null
        audioRouter.release()
        scope.cancel()
    }

    companion object {
        private const val TAG = "WebRtcMeshCallEngine"
        private val factoryInitOnce = AtomicBoolean(false)

        fun selectCameraName(
            deviceNames: List<String>,
            preferFront: Boolean,
            isFrontFacing: (String) -> Boolean,
            isBackFacing: (String) -> Boolean
        ): String? {
            if (deviceNames.isEmpty()) return null
            return deviceNames.firstOrNull { name ->
                if (preferFront) isFrontFacing(name) else isBackFacing(name)
            } ?: deviceNames.firstOrNull()
        }

        fun selectOppositeCameraName(
            deviceNames: List<String>,
            currentName: String?,
            targetFront: Boolean,
            isFrontFacing: (String) -> Boolean,
            isBackFacing: (String) -> Boolean
        ): String? {
            if (deviceNames.size <= 1) return null
            val matchingFacing = deviceNames.firstOrNull { name ->
                name != currentName && if (targetFront) isFrontFacing(name) else isBackFacing(name)
            }
            if (matchingFacing != null) return matchingFacing
            return deviceNames.firstOrNull { it != currentName }
        }

        private fun ensureFactoryInitialized(context: Context) {
            if (factoryInitOnce.compareAndSet(false, true)) {
                PeerConnectionFactory.initialize(
                    PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                        .setEnableInternalTracer(false)
                        .createInitializationOptions()
                )
            }
        }
    }
}

@Composable
private fun WebRtcVideoView(
    eglContext: EglBase.Context,
    videoTrack: VideoTrack,
    mirror: Boolean,
    isOverlay: Boolean,
    isFloatingOverlay: Boolean,
    modifier: Modifier = Modifier
) {
    var rendererRef by remember { mutableStateOf<SurfaceViewRenderer?>(null) }

    DisposableEffect(videoTrack, rendererRef) {
        val view = rendererRef
        if (view != null) {
            runCatching { videoTrack.addSink(view) }
        }
        onDispose {
            if (view != null) {
                runCatching { videoTrack.removeSink(view) }
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            rendererRef?.let { view ->
                runCatching { view.clearImage() }
                runCatching { view.release() }
            }
            rendererRef = null
        }
    }

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            SurfaceViewRenderer(ctx).apply {
                isClickable = false
                isFocusable = false
                init(eglContext, null)
                setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL)
                setEnableHardwareScaler(true)
                setMirror(mirror)
                if (isFloatingOverlay) {
                    setZOrderOnTop(true)
                } else {
                    setZOrderOnTop(false)
                    setZOrderMediaOverlay(isOverlay)
                }
                rendererRef = this
            }
        },
        update = { view ->
            view.setMirror(mirror)
        }
    )
}

private open class SimpleSdpObserver(
    private val label: String,
    private val onSetSuccessAction: (() -> Unit)? = null
) : SdpObserver {
    override fun onCreateSuccess(desc: SessionDescription?) {}
    override fun onSetSuccess() {
        onSetSuccessAction?.invoke()
    }

    override fun onCreateFailure(error: String?) {
        Log.w("WebRtcSdp", "$label create failure: $error")
    }

    override fun onSetFailure(error: String?) {
        Log.w("WebRtcSdp", "$label set failure: $error")
    }
}
