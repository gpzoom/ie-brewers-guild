import { createFileRoute } from "@tanstack/react-router";
import { CollaborationsSection } from "@/components/portal/CollaborationsSection";
import { InfoBox } from "@/components/admin/basics/ui";
import { useMemberEditing } from "@/components/admin/MemberEditingContext";

/** Collaborations (Producers only): the same screen as the portal's section. */
export const Route = createFileRoute("/admin/collaborations")({
  component: CollaborationsRoute,
});

function CollaborationsRoute() {
  const editing = useMemberEditing();
  if (editing && editing.memberType !== "producer") {
    return <InfoBox>Collaborations is only for Producers.</InfoBox>;
  }
  return <CollaborationsSection />;
}
