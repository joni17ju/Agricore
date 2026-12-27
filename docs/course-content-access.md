# Course Content access

"Course Content" is the area where modules, lessons and missions are managed.
Students keep the words "Modules" and "Lessons". Nothing there changes.

## Audit (before this change)

- The instructor menu showed a read only lessons item. Instructors could read modules and lessons only.
- Every write route used `requireContentEditor`, which let in only the admin.
- Archive was done with `DELETE /modules/:id` and `DELETE /lessons/:id`. Nothing was ever deleted for good.
- Game settings, the syllabus, school years and the activity log were admin only.

## Who can do what

Yes = allowed. 403 = refused by the server.

| Action | Student | Instructor before | Instructor after | Admin before | Admin after |
|---|---|---|---|---|---|
| View module and lesson lists | yes (published) | yes | yes | yes | yes |
| Open the editor, edit modules, lessons, missions | 403 | 403 | yes | yes | yes |
| Create modules, lessons, missions | 403 | 403 | yes | yes | yes |
| Publish and unpublish a lesson | 403 | 403 | yes | yes | yes |
| Reorder lessons | 403 | 403 | yes | yes | yes |
| Archive and bring back | 403 | 403 | yes | yes | yes |
| View version history with editor names | 403 | 403 | yes | yes | yes |
| Restore a version the person saved | 403 | 403 | yes | yes | yes |
| Restore a version another editor saved | 403 | 403 | 403 | yes | yes |
| Permanent delete (archived modules, lessons) | 403 | 403 | 403 | none | yes |
| Game and XP rules (XP values, pass mark, bonus caps) | 403 | 403 | 403 | yes | yes |
| Batches, syllabus, instructor accounts, all sections, system settings | 403 | 403 | 403 | yes | yes |

## Rules for every save

- A save creates a new version with the editor's name and time. Version 1 never changes.
- The server checks the role (instructor or admin) on every save.
- A save that breaks the 4 A's rules is refused with a plain message.
- The editor shows "Unsaved changes" and asks before archive, unpublish or leaving with unsaved changes.

## Middleware

- `requireContentManager`: instructor or admin. Used on the content routes.
- `requireAdmin` (and `requireContentEditor`, which means admin): used on the admin only routes.

## Addresses

- Instructor: `/instructor/course-content`. Admin: `/admin/course-content`.
- Old addresses `/instructor/modules` and `/admin/modules` redirect to the new ones.

## Tabs inside Course Content

Modules, Lessons, Missions and Points and rules. Missions lists every level with Edit (its
content) and, for the administrator, Settings (the level settings per section, which were on
the Game settings page). Points and rules explains the XP, bonus, cap and pass mark rules in
plain words; instructors see it read only.
Students keep "Modules" and "Lessons" in their own menu.
