export const DEFAULT_CLIPPER_DISCORD_URL = "https://discord.com/channels/1574350293192282202/1580844957206454394";

export interface DiscordTicketResult {
  created: boolean;
  ticketId: string | null;
  ticketUrl: string;
  ticketStatus: "OPEN" | "NOT_CONFIGURED";
}

/**
 * Creates a Discord support thread/ticket when DISCORD_BOT_TOKEN and
 * DISCORD_TICKET_CHANNEL_ID are configured. Never transmits passwords or secrets.
 */
export async function createClipperOnboardingTicket(params: {
  applicationId: string;
  referenceCode: string;
  campaignTitle: string;
  discordUsername: string;
  instagramUsername: string;
}): Promise<DiscordTicketResult> {
  const botToken = (process.env.DISCORD_BOT_TOKEN || "").trim();
  const channelId = (process.env.DISCORD_TICKET_CHANNEL_ID || "").trim();
  const guildId = (process.env.DISCORD_GUILD_ID || "").trim();

  if (!botToken || !channelId) {
    return {
      created: false,
      ticketId: null,
      ticketUrl: DEFAULT_CLIPPER_DISCORD_URL,
      ticketStatus: "NOT_CONFIGURED",
    };
  }

  try {
    const threadName = `clipper-${params.referenceCode}-${params.discordUsername}`.slice(0, 90);
    const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/threads`, {
      method: "POST",
      headers: {
        Authorization: `Bot ${botToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: threadName,
        auto_archive_duration: 1440,
        type: 12, // GUILD_PRIVATE_THREAD
      }),
    });

    if (!res.ok) {
      return {
        created: false,
        ticketId: null,
        ticketUrl: DEFAULT_CLIPPER_DISCORD_URL,
        ticketStatus: "NOT_CONFIGURED",
      };
    }

    const thread: any = await res.json();
    const ticketId = thread?.id || null;

    if (ticketId) {
      // Post non-sensitive onboarding summary into the thread (NO passwords ever)
      await fetch(`https://discord.com/api/v10/channels/${ticketId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bot ${botToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: [
            `**New Clipper Onboarding Ticket** (${params.referenceCode})`,
            `• **Campaign:** ${params.campaignTitle}`,
            `• **Discord:** ${params.discordUsername}`,
            `• **Instagram:** @${params.instagramUsername.replace(/^@/, "")}`,
            `• **Application ID:** \`${params.applicationId}\``,
          ].join("\n"),
        }),
      }).catch(() => null);
    }

    const ticketUrl =
      ticketId && guildId
        ? `https://discord.com/channels/${guildId}/${ticketId}`
        : DEFAULT_CLIPPER_DISCORD_URL;

    return {
      created: Boolean(ticketId),
      ticketId,
      ticketUrl,
      ticketStatus: ticketId ? "OPEN" : "NOT_CONFIGURED",
    };
  } catch (err: any) {
    console.warn("[DISCORD_TICKET_WARN]", err?.message);
    return {
      created: false,
      ticketId: null,
      ticketUrl: DEFAULT_CLIPPER_DISCORD_URL,
      ticketStatus: "NOT_CONFIGURED",
    };
  }
}
