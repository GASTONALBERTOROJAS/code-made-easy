import os
import json
import urllib.parse
from datetime import datetime, timezone

target_timestamp = int(datetime(2026, 8, 5, 12, 21, 0, tzinfo=timezone.utc).timestamp() * 1000)

history_dir = os.path.expandvars(r"%APPDATA%\Code\User\History")
workspace_prefix = "file:///c%3a/users/rojasg1/onedrive%20-%20nordex%20se/desktop/ndx/code-made-easy"

restored_files = []
found_resources = set()

print("Scanning history directory...")
for folder in os.listdir(history_dir):
    folder_path = os.path.join(history_dir, folder)
    if not os.path.isdir(folder_path):
        continue
    
    entries_file = os.path.join(folder_path, "entries.json")
    if not os.path.exists(entries_file):
        continue
        
    try:
        with open(entries_file, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        continue
        
    resource = data.get("resource", "")
    if resource.lower().startswith(workspace_prefix):
        found_resources.add(resource)
        
        parsed_path = urllib.parse.unquote(resource[8:])
        if parsed_path[1] == '|':
            parsed_path = parsed_path[0] + ':' + parsed_path[2:]
            
        entries = data.get("entries", [])
        valid_entries = [e for e in entries if e.get("timestamp", 0) <= target_timestamp]
        
        if not valid_entries:
            # Maybe there are entries but they are newer?
            print(f"Skipping {parsed_path} because no entries are before target timestamp.")
            continue
            
        valid_entries.sort(key=lambda x: x["timestamp"], reverse=True)
        best_entry = valid_entries[0]
        
        source_file = os.path.join(folder_path, best_entry["id"])
        if not os.path.exists(source_file):
            print(f"Skipping {parsed_path} because source file {source_file} missing.")
            continue
            
        with open(source_file, "rb") as f:
            content = f.read()
            
        needs_restore = True
        if os.path.exists(parsed_path):
            with open(parsed_path, "rb") as f:
                if f.read() == content:
                    needs_restore = False
                    
        if needs_restore:
            os.makedirs(os.path.dirname(parsed_path), exist_ok=True)
            with open(parsed_path, "wb") as f:
                f.write(content)
            restored_files.append((parsed_path, best_entry["timestamp"]))

print(f"Found {len(found_resources)} files in this workspace in history.")
print(f"Restored {len(restored_files)} files:")
for f, ts in restored_files:
    dt = datetime.fromtimestamp(ts/1000.0).strftime('%Y-%m-%d %H:%M:%S')
    print(f"- {f} (from {dt})")

