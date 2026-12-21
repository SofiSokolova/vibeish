# join-requests

## MODIFIED Requirements

### Requirement: Note with a request
Asking to join, from a card in the feed or the meetup's screen, SHALL open a sheet, "Note with your request", where the person can write a note of up to 300 characters or leave it empty before tapping "Send request". When someone the person blocked is in the group, a warning comes first, as `blocking` describes.

#### Scenario: Sheet
- **WHEN** the sheet opens
- **THEN** it has an empty "Note" field, "{{name}} will see your note and your profile." with the organizer's name, "Send request" and "Cancel"

#### Scenario: Ready for typing
- **WHEN** the sheet opens, also after the warning
- **THEN** the cursor is in the "Note" field and on a phone the keyboard is open, and it stays closed once the person closes it

#### Scenario: Sending
- **WHEN** the person taps "Send request", with or without a note
- **THEN** the request with the note goes to the organizer and the sheet closes

#### Scenario: Changing one's mind
- **WHEN** the person taps "Cancel" or beside the sheet
- **THEN** the sheet closes, nothing is sent and the card stays where it was

#### Scenario: Meetup closed meanwhile
- **WHEN** the meetup filled up, started, was cancelled or can no longer be seen by the time the request goes out
- **THEN** the sheet says "You can't ask to join this meetup anymore: it's full or closed." and nothing is sent

#### Scenario: Sent before
- **WHEN** the person already asked to join this meetup, for example on another device
- **THEN** the app treats the request as sent

#### Scenario: No connection
- **WHEN** the request cannot reach the server
- **THEN** the sheet says "No connection. Check your internet and try again." and keeps the note
