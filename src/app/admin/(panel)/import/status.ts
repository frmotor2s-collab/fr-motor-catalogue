export const STATUS_LABEL: Record<string, { t: string; tone: "zinc" | "green" | "amber" | "red" | "blue" }> = {
  staged: { t: "Menunggu pengesahan", tone: "blue" },
  committed: { t: "Diimport", tone: "green" },
  rolled_back: { t: "Dibatalkan (rollback)", tone: "amber" },
  cancelled: { t: "Dibatalkan", tone: "zinc" },
}

