import * as React from "react";
import { useEffect, useState } from "react";
import { Combobox, Field, Option } from "@fluentui/react-components";
import { Team } from "../../domain/models";

export default function TeamPicker({
  teams,
  selectedId,
  onSelect,
}: {
  teams: Team[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const label = teams.find((team) => team.id === selectedId)?.name || "All Teams";
  const [value, setValue] = useState(label);
  const [typing, setTyping] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setValue(label);
    setTyping(false);
  }, [label]);
  const query = typing ? value.toLocaleLowerCase() : "";

  return (
    <Field label="Team">
      <Combobox
        open={open}
        onOpenChange={(_, data) => setOpen(data.open)}
        aria-label="Team"
        value={value}
        selectedOptions={[selectedId || "all"]}
        onChange={(event) => {
          setValue(event.target.value);
          setTyping(true);
          setOpen(true);
        }}
        onBlur={() => {
          setValue(label);
          setTyping(false);
        }}
        onOptionSelect={(_, data) => {
          const id = data.optionValue === "all" ? "" : data.optionValue;
          if (id !== undefined) {
            onSelect(id);
            setValue(data.optionText || "All Teams");
            setTyping(false);
            setOpen(false);
          }
        }}
      >
        {"all teams".includes(query) && <Option value="all">All Teams</Option>}
        {teams
          .filter((team) => team.name.toLocaleLowerCase().includes(query))
          .map((team) => (
            <Option key={team.id} value={team.id}>
              {team.name}
            </Option>
          ))}
      </Combobox>
    </Field>
  );
}
