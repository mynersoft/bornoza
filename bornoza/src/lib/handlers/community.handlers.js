import { AppError } from "../errors.js";
import { rateLimit } from "../rateLimit.js";
import { ok } from "../response.js";
import { withAuth } from "../../middleware/auth.js";
import { checkWritingGrammar } from "../writingAssistantService.js";
import { recognizeHandwritingImage } from "../communityOcrService.js";
import { readJson } from "../../validators/auth.validator.js";
import {
  createCommunityPost,
  createPostComment,
  deleteCommunityPost,
  deletePostComment,
  editCommunityPost,
  listCommunityFeed,
  listPostComments,
  togglePostLike,
} from "../../modules/community/community.service.js";

function enforceUserActionRateLimit(user, actionKey, limit) {
  const key = `community:${actionKey}:${String(user._id)}`;
  if (!rateLimit(key, { limit, windowMs: 60_000 })) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      "You are performing this action too quickly. Please wait a few seconds.",
      { "Retry-After": "15" }
    );
  }
}

export const getCommunityFeedHandler = withAuth(
  async (request, { user }) => {
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || 1);
    const limit = Number(searchParams.get("limit") || 10);
    const data = await listCommunityFeed({ userDoc: user, page, limit });
    return ok(data);
  },
  { limit: 60 }
);

export const postCommunityPostHandler = withAuth(
  async (request, { user }) => {
    enforceUserActionRateLimit(user, "create-post", 8);
    const body = await readJson(request);
    const post = await createCommunityPost({
      userDoc: user,
      content: body?.content,
    });
    return ok({ post }, 201);
  },
  { limit: 15 }
);

export const patchCommunityPostHandler = withAuth(
  async (request, { user, params }) => {
    enforceUserActionRateLimit(user, "edit-post", 15);
    const { postId } = await params;
    const body = await readJson(request);
    const post = await editCommunityPost({
      userDoc: user,
      postId,
      content: body?.content,
    });
    return ok({ post });
  },
  { limit: 25 }
);

export const deleteCommunityPostHandler = withAuth(
  async (_request, { user, params }) => {
    enforceUserActionRateLimit(user, "delete-post", 15);
    const { postId } = await params;
    const data = await deleteCommunityPost({ userDoc: user, postId });
    return ok(data);
  },
  { limit: 25 }
);

export const postToggleLikeHandler = withAuth(
  async (_request, { user, params }) => {
    enforceUserActionRateLimit(user, "like", 40);
    const { postId } = await params;
    const data = await togglePostLike({ userDoc: user, postId });
    return ok(data);
  },
  { limit: 50 }
);

export const getPostCommentsHandler = withAuth(
  async (request, { user, params }) => {
    const { postId } = await params;
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || 1);
    const limit = Number(searchParams.get("limit") || 20);
    const data = await listPostComments({
      userDoc: user,
      postId,
      page,
      limit,
    });
    return ok(data);
  },
  { limit: 60 }
);

export const postCreateCommentHandler = withAuth(
  async (request, { user, params }) => {
    enforceUserActionRateLimit(user, "create-comment", 15);
    const { postId } = await params;
    const body = await readJson(request);
    const data = await createPostComment({
      userDoc: user,
      postId,
      content: body?.content,
    });
    return ok(data, 201);
  },
  { limit: 25 }
);

export const deletePostCommentHandler = withAuth(
  async (_request, { user, params }) => {
    enforceUserActionRateLimit(user, "delete-comment", 20);
    const { postId, commentId } = await params;
    const data = await deletePostComment({
      userDoc: user,
      postId,
      commentId,
    });
    return ok(data);
  },
  { limit: 30 }
);

export const postCommunityOcrHandler = withAuth(
  async (request, { user }) => {
    enforceUserActionRateLimit(user, "ocr", 8);

    const contentType = String(request.headers.get("content-type") || "").toLowerCase();
    let imageBase64 = "";
    let mimeType = "image/jpeg";

    if (contentType.includes("multipart/form-data")) {
      let formData;
      try {
        formData = await request.formData();
      } catch {
        throw new AppError(400, "INVALID_FORM_DATA", "Could not read uploaded image.");
      }
      const file = formData.get("image");
      if (!file || typeof file.arrayBuffer !== "function") {
        throw new AppError(400, "IMAGE_REQUIRED", "Please select or capture an image.");
      }
      if (file.size > 6 * 1024 * 1024) {
        throw new AppError(
          400,
          "IMAGE_TOO_LARGE",
          "Image must be 6 MB or smaller."
        );
      }
      let buffer = Buffer.from(await file.arrayBuffer());
      imageBase64 = buffer.toString("base64");
      mimeType = file.type || "image/jpeg";
      buffer.fill(0);
      buffer = null;
    } else {
      const body = await readJson(request);
      imageBase64 = String(body?.imageBase64 || "");
      mimeType = String(body?.mimeType || "image/jpeg");
    }

    const isPremium =
      user?.subscriptionStatus === "active" || user?.subscriptionStatus === "trial";

    try {
      const result = await recognizeHandwritingImage({
        imageBase64,
        mimeType,
        userId: user?.firebaseUid || "system",
        isPremium,
      });

      if (!result.text) {
        throw new AppError(
          422,
          "NO_TEXT_FOUND",
          "No readable English handwriting was detected. Please retake the photo in clearer lighting."
        );
      }

      return ok({
        text: result.text,
      });
    } finally {
      imageBase64 = "";
    }
  },
  { limit: 12 }
);

export const postWritingAssistantCheckHandler = withAuth(
  async (request, { user }) => {
    enforceUserActionRateLimit(user, "writing-check", 35);
    const body = await readJson(request);
    const isPremium =
      user?.subscriptionStatus === "active" || user?.subscriptionStatus === "trial";
    const data = await checkWritingGrammar({
      text: body?.text,
      language: body?.language,
      maxChars: body?.maxChars,
      userId: user?.firebaseUid || String(user?._id || "system"),
      isPremium,
    });
    return ok(data);
  },
  { limit: 40 }
);
