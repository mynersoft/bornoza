export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  handleSslcommerzCallback as GET,
  handleSslcommerzCallback as POST,
} from "@/lib/handlers/payments.handlers";
