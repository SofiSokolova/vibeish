# meetup-chat Specification

## Purpose

Gives the people of a meetup a group chat to get to know each other and agree on the details, from the first invitation until a few days after the meetup.

## Requirements

### Requirement: Who is in the chat
A meetup's chat SHALL open when the organizer invites the first person, and SHALL be open only to the organizer and the people invited.

#### Scenario: Ways in
- **WHEN** the chat is open
- **THEN** the organizer reaches it from "Chat" on their meetup and "Group chat" on its requests screen, and an invited person from "Open chat" on their request

#### Scenario: Nobody invited yet
- **WHEN** the meetup has no chat yet, or the person is not in it
- **THEN** the chat screen says "The chat opens once the organizer invites the first person."

### Requirement: Chat screen
The "Chat" screen SHALL show the meetup at the top with its picture, title, "In the chat:" with the number of people, "About the meetup", when and where, then the line saying the chat is open, the greeting of the bot "Vibi", and the latest 200 messages.

#### Scenario: Bot's greeting
- **WHEN** the chat opens
- **THEN** after "The chat is open: the organizer, everyone invited to the meetup and the bot Vibi are here." the bot greets everyone and links to "Rules", which opens the community rules

#### Scenario: About the meetup
- **WHEN** the person taps "About the meetup"
- **THEN** the meetup's own screen opens

#### Scenario: Messages
- **WHEN** messages show
- **THEN** each shows its text and time, with the sender's name over other people's messages, and the person's own messages on the other side, except messages a block collapses, as `blocking` describes

#### Scenario: Sender deleted their account
- **WHEN** the sender of a message has deleted their account
- **THEN** the message stays, shown from "Deleted account"

#### Scenario: Loading fails
- **WHEN** the chat cannot be loaded
- **THEN** the screen says "Couldn't load the chat. Check your internet connection and try again." with "Try again"

### Requirement: Writing messages
The person SHALL write messages of up to 2000 characters in the "Message" field and send them with "Send", or with Enter on the web, where Shift+Enter starts a new line.

#### Scenario: Sending
- **WHEN** the person sends a message
- **THEN** it shows at once, dimmed, until it is saved

#### Scenario: Sending fails
- **WHEN** the message cannot be sent
- **THEN** its text returns to the field and the chat says "No connection. Check your internet and try again." or "Something went wrong. Please try again."

#### Scenario: Typing on a phone
- **WHEN** the keyboard opens, or the typed text grows to more lines, while the newest messages are in view
- **THEN** the field stays above the keyboard and the newest messages stay in view above the field

### Requirement: Live messages and reading
The chat SHALL show new messages and the members' reading as they happen, mark the chat read up to the newest message while it is open, and give the person's own messages ticks for "Delivered", which turn to "Read" once someone else has read them.

#### Scenario: New message
- **WHEN** someone else writes while the chat is open
- **THEN** the message appears without reloading and counts as read

#### Scenario: Read
- **WHEN** another member has read the chat past the person's message
- **THEN** that message's ticks change color from "Delivered" to "Read"

### Requirement: Newest messages in view
The chat SHALL open at its newest messages and follow new ones while the newest are in view, and SHALL leave the person where they are while they read older ones.

#### Scenario: At the newest messages
- **WHEN** new messages come while the newest ones are in view
- **THEN** the chat moves on, so the new ones are in view too

#### Scenario: Reading older messages
- **WHEN** new messages come after the person scrolled up to older ones
- **THEN** the older ones stay where they are on the screen, and the new ones wait at the end of the chat

#### Scenario: Own message
- **WHEN** the person sends a message, also after scrolling up to older ones
- **THEN** the chat moves to that message

### Requirement: Unread messages
The app SHALL count, for each meetup chat the person is in, the messages from others that they have not read, leaving out people they blocked, and SHALL show the count on "Chat", "Open chat", "Group chat" and, added up, on "My meetups" in the menu.

#### Scenario: Reading clears the count
- **WHEN** the person opens a chat with unread messages
- **THEN** its count goes away

### Requirement: Chat after the meetup
After the meetup's day, or once it is cancelled, the chat SHALL say until when people can still write, and once it closes SHALL replace the field with the date the chat will be deleted, as `meetup-lifecycle` sets them.

#### Scenario: Meetup over
- **WHEN** the meetup's day is over and the chat is still open
- **THEN** a line above the field says "The meetup is over. You can write here until the end of {{date}}."

#### Scenario: Meetup cancelled
- **WHEN** the meetup was cancelled and the chat is still open
- **THEN** the line says "The meetup is cancelled. You can write here until the end of {{date}}."

#### Scenario: Archived
- **WHEN** the chat has closed, even while it is on screen
- **THEN** the field gives way to "This chat is archived and will be deleted on {{date}}.", the messages stay readable and nobody can write
