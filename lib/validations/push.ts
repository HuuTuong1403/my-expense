import { z } from "zod";
import { isPushEndpoint } from "@/lib/push";

const INVALID = "Dữ liệu không hợp lệ";

const endpoint = z.string({ error: INVALID }).max(2048, INVALID);

export const pushSubscriptionSchema = z.object({
  endpoint: endpoint.refine(isPushEndpoint, "Dịch vụ thông báo không được hỗ trợ"),
  // Base64url of a 65 byte public key and a 16 byte secret, padding optional.
  keys: z.object(
    {
      p256dh: z.string({ error: INVALID }).regex(/^[A-Za-z0-9_-]{87}=?$/, INVALID),
      auth: z.string({ error: INVALID }).regex(/^[A-Za-z0-9_-]{22}(==)?$/, INVALID),
    },
    { error: INVALID },
  ),
});

export const pushEndpointSchema = z.object({ endpoint }, { error: INVALID });

export const pushStatusSchema = endpoint.optional();
