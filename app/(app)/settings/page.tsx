import { redirect } from "next/navigation";
import { getSettingsState } from "@/actions/settings";
import { SettingsForm } from "@/components/settings/settings-form";

export default async function SettingsPage() {
  const result = await getSettingsState();
  if (!result.success || !result.data) {
    redirect("/login");
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Cài đặt</h1>
      <SettingsForm
        theme={result.data.theme}
        biometricEnabled={result.data.biometricEnabled}
        email={result.data.email}
        name={result.data.name}
      />
    </div>
  );
}
