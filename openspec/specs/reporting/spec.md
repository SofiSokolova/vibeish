# reporting Specification

## Purpose

Lets people flag a meetup, a chat message or a person that breaks the community rules, so moderators can act on it, without the reported person learning who sent the report.

## Requirements

### Requirement: Report a meetup
A person SHALL be able to report a meetup that someone else organizes with the "Report a problem" button on the meetup's screen.

#### Scenario: Someone else's meetup
- **WHEN** the person taps "Report a problem" on the screen of a meetup someone else organizes
- **THEN** the report dialog opens with the title "Report a problem"

#### Scenario: Own meetup
- **WHEN** the person opens the screen of their own meetup
- **THEN** the screen has no "Report a problem" button

#### Scenario: Cancelled or past meetup
- **WHEN** the meetup is cancelled or already over
- **THEN** the person can still report it

#### Scenario: Organizer deleted the account
- **WHEN** the meetup's organizer has deleted the account
- **THEN** the person can still report the meetup

### Requirement: Report a message
A person SHALL be able to report a message someone else wrote in a meetup chat from the menu that opens when they long-press the message.

#### Scenario: Someone else's message
- **WHEN** the person long-presses a message someone else wrote
- **THEN** a menu with "Report message" opens next to it, and "Report message" opens the report dialog with the title "Report message"

#### Scenario: Own message or the bot's greeting
- **WHEN** the person long-presses their own message or Vibi's greeting
- **THEN** no menu opens

#### Scenario: Message from a deleted account
- **WHEN** the person long-presses a message shown as from "Deleted account"
- **THEN** the menu with "Report message" opens as for any other message

#### Scenario: Collapsed message
- **WHEN** a message from someone the person blocked is collapsed
- **THEN** long-pressing it opens no menu until the person taps "Show"

#### Scenario: Chat no longer takes messages
- **WHEN** the meetup is over or cancelled and its chat no longer takes new messages
- **THEN** the person can still report the messages in it

### Requirement: Report a person
A person SHALL be able to report someone with the "Report" button on that person's profile.

#### Scenario: From the profile
- **WHEN** the person taps "Report" on someone's profile
- **THEN** the report dialog opens with the title "Report user"

### Requirement: Report dialog
The report dialog SHALL ask for one of six reasons and optional details, say that reports are anonymous, and send the report only once a reason is picked.

#### Scenario: What the dialog shows
- **WHEN** the report dialog opens
- **THEN** it lists the reasons "Spam or advertising", "Insults or harassment", "Inappropriate content", "Scam", "Safety threat" and "Other" with none picked, a "Details" field, the line "All reports stay anonymous.", "Send" and "Cancel"

#### Scenario: No reason picked
- **WHEN** no reason is picked yet
- **THEN** "Send" cannot be tapped

#### Scenario: Long details
- **WHEN** the person types details
- **THEN** the field takes at most 1,000 characters

#### Scenario: Cancel
- **WHEN** the person taps "Cancel"
- **THEN** the dialog closes and nothing is sent

#### Scenario: Sending fails
- **WHEN** the report cannot be sent, for example without a connection
- **THEN** the dialog stays open with the picked reason and the details, and says what went wrong

### Requirement: What a report keeps
Every report SHALL keep its reason, its details and a copy of what was reported as it was at that moment, and stay unknown to the person it is about.

#### Scenario: Reported content changes later
- **WHEN** after the report the meetup is edited or deleted, the message is deleted, or the person changes their profile or deletes the account
- **THEN** the report still holds the meetup's title, description and place, the message's text, or the person's name and About text as they were when it was sent

#### Scenario: Notes to the reporter's meetups
- **WHEN** the reported person has asked to join any of the reporter's meetups
- **THEN** a report about that person also keeps the notes they sent with those requests

#### Scenario: Anonymity
- **WHEN** someone is reported
- **THEN** nothing in the app tells them about the report or who sent it

### Requirement: Confirmation and offer to block
After a report is sent, the report dialog SHALL confirm it and offer to block the person behind what was reported, when there is someone the person can still block.

#### Scenario: Meetup reported
- **WHEN** a report about a meetup is sent
- **THEN** the dialog shows "Report sent", the text "Thanks! Moderators will check the meetup and take action if it breaks the rules.", a "Block organizer" button and "Done"

#### Scenario: Message reported
- **WHEN** a report about a message is sent
- **THEN** the dialog shows "Report sent", the text "Thanks! Moderators will check the message and take action if it breaks the rules.", a "Block author" button and "Done"

#### Scenario: Person reported
- **WHEN** a report about a person is sent
- **THEN** the dialog shows "Report sent", the text "Thanks! Moderators will look into it and take action if the rules were broken.", a "Block" button and "Done"

#### Scenario: Nobody to block
- **WHEN** the organizer or the author of the reported message deleted the account, or the person has already blocked them
- **THEN** the dialog shows the confirmation with "Done" only

#### Scenario: Block from the confirmation
- **WHEN** the person taps "Block organizer", "Block author" or "Block"
- **THEN** the block confirmation for that person opens

#### Scenario: Done
- **WHEN** the person taps "Done"
- **THEN** the dialog closes and the person stays on the screen they reported from
