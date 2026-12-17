# notifications Specification

## Purpose

Tells people what happens to their meetups and requests as it happens: a list behind the bell in the feed's header on Android and the web, push notifications on Android, and settings for which kinds they get.

## Requirements

### Requirement: Notifications list
The bell in the feed's header SHALL open "Notifications", which lists the person's notifications of the last 30 days, newest first, under "Today" and "Earlier", each with its kind's icon, a title, a line about the meetup and when it came.

#### Scenario: Opening the list
- **WHEN** the person taps the bell
- **THEN** "Notifications" opens with a back button, and today's notifications show under "Today" and older ones under "Earlier"

#### Scenario: Nothing yet
- **WHEN** the person has no notifications from the last 30 days
- **THEN** the screen shows a bell and "No notifications"

#### Scenario: Older notifications
- **WHEN** a notification is more than 30 days old, or its meetup has been deleted
- **THEN** it no longer shows

#### Scenario: Chat messages
- **WHEN** someone writes in a chat the person is in
- **THEN** nothing is added to the list: the chat's own counters show the new messages

#### Scenario: Loading fails
- **WHEN** the notifications cannot be loaded
- **THEN** the screen says "Couldn't load notifications. Check your internet connection and try again." with "Try again"

### Requirement: New notifications
The bell SHALL show how many notifications the person has not seen yet, and opening the list SHALL mark them all as seen while it highlights them for that visit.

#### Scenario: Counting
- **WHEN** notifications arrive that the person has not seen, including while the feed is open
- **THEN** the bell shows their number, or "9+" for more than nine

#### Scenario: Opening the list
- **WHEN** the person opens the list
- **THEN** the new notifications are highlighted and the bell's number goes away

#### Scenario: Coming back
- **WHEN** the person opens the list again without anything new
- **THEN** nothing is highlighted

### Requirement: New requests notify the organizer
The organizer SHALL get one notification per meetup that counts the requests that came since they last opened the list, with the meetup's title.

#### Scenario: First request
- **WHEN** someone asks to join the organizer's meetup
- **THEN** the organizer gets "New request" with the meetup's title

#### Scenario: More requests
- **WHEN** more people ask to join before the organizer opens the list
- **THEN** the same notification says "{{count}} new requests" and moves to the top

#### Scenario: After the list was opened
- **WHEN** a request comes after the organizer has opened the list
- **THEN** a new notification starts counting from one

### Requirement: Answers notify the person who asked
A person who asked to join SHALL be notified when the organizer invites them or answers "Not this time".

#### Scenario: Invited
- **WHEN** the organizer invites the person
- **THEN** they get "You're invited!" with "{{title}}. The group chat is open."

#### Scenario: Not this time
- **WHEN** the organizer answers "Not this time"
- **THEN** they get "Not this time" with "{{title}}. There are other meetups in the feed."

#### Scenario: The group filled up
- **WHEN** the group fills up before the organizer answers
- **THEN** no notification comes, and "Meetups" shows the request as "No spots left"

### Requirement: Someone leaving notifies the organizer
The organizer SHALL be notified when a person they invited withdraws from the meetup.

#### Scenario: An invited person withdraws
- **WHEN** a person in the group withdraws
- **THEN** the organizer gets "{{name}} isn't coming" with "{{title}}. A spot opened up."

#### Scenario: A waiting request is withdrawn
- **WHEN** a person withdraws a request the organizer has not answered
- **THEN** no notification comes

#### Scenario: An invited person deletes their account
- **WHEN** a person in the group deletes their account
- **THEN** their spot opens without a notification

#### Scenario: The person's account was deleted later
- **WHEN** the person who withdrew has since deleted their account
- **THEN** the notification says "Someone isn't coming"

### Requirement: Cancellations notify the group
Everyone invited to a meetup or waiting for an answer SHALL be notified when it is cancelled, whether its organizer cancelled it or deleted their account.

#### Scenario: A person in the group
- **WHEN** a meetup the person is invited to is cancelled
- **THEN** they get "Meetup cancelled" with "{{title}}. The chat stays open until {{date}}."

#### Scenario: A person waiting for an answer
- **WHEN** a meetup the person asked to join is cancelled before they got an answer
- **THEN** they get "Meetup cancelled" with the meetup's title

#### Scenario: The organizer deleted their account
- **WHEN** an upcoming meetup is cancelled because its organizer deleted their account
- **THEN** the group and the people waiting are notified the same way

#### Scenario: The organizer
- **WHEN** the organizer cancels their meetup
- **THEN** the organizer gets no notification about it

### Requirement: Reminders before a meetup
The organizer and everyone invited SHALL get a reminder an hour before a meetup that has a time, and at 19:00 in the meetup's city on the evening before a meetup whose time is agreed in the chat.

#### Scenario: Time set
- **WHEN** a meetup with a time starts in an hour
- **THEN** the organizer and the people invited get "In an hour, at {{time}}" with "{{title}} · {{place}}", the time as in the meetup's city

#### Scenario: Time agreed in the chat
- **WHEN** it is 19:00 in the meetup's city on the evening before a meetup whose time is agreed in the chat
- **THEN** they get "Meetup tomorrow" with "{{title}} · time agreed in the chat"

#### Scenario: Nobody invited
- **WHEN** nobody has been invited by then
- **THEN** no reminder comes

#### Scenario: Cancelled meetup
- **WHEN** the meetup was cancelled
- **THEN** no reminder comes

#### Scenario: Too late for a reminder
- **WHEN** a meetup is published, or a person is invited, after its reminder time
- **THEN** that meetup, or that person, gets no reminder

### Requirement: Blocks stay silent
Notifications SHALL leave out what someone the person blocked does, and nobody SHALL be notified about requests that a block cancels.

#### Scenario: Requests a block cancels
- **WHEN** a block withdraws the blocker's requests and declines the other person's requests
- **THEN** neither of the two gets a notification about it

#### Scenario: Messages from someone blocked
- **WHEN** someone the person blocked writes in a chat they share
- **THEN** the person gets no push for it

#### Scenario: The blocked person
- **WHEN** the person who blocked someone writes in a chat they share
- **THEN** the blocked person gets the push as usual, so the block does not show

### Requirement: Push notifications on Android
On Android, while the phone allows the app's notifications, each notification in the list and each chat message SHALL also arrive as a push, its title ending with its kind's emoji.

#### Scenario: Emoji
- **WHEN** a push arrives
- **THEN** its title ends with 🥳 for an invitation, 🙌 for new requests, 😢 for a cancellation, 👋 for someone who isn't coming, ⏰ for a reminder, 🍀 for "Not this time" and 💬 for a chat message

#### Scenario: Silent answer
- **WHEN** a "Not this time" push arrives
- **THEN** it comes without a sound

#### Scenario: App in front
- **WHEN** a push arrives while the app is open
- **THEN** it shows as a banner, unless it is a message from the chat that is open

#### Scenario: The web
- **WHEN** the person uses the web app
- **THEN** no pushes come: notifications show only in the list

### Requirement: Chat message pushes
A message in a meetup's chat SHALL push to every other member, titled with the meetup's title, with the sender's name and the message, and a newer push from the same chat SHALL replace the older one.

#### Scenario: One message
- **WHEN** someone writes in the chat
- **THEN** the other members get a push titled "{{title}} 💬" that says "{{name}}: {{message}}"

#### Scenario: Several messages
- **WHEN** more messages arrive before the person reads the chat
- **THEN** the newest push replaces the one before and adds "{{count}} more new messages"

#### Scenario: Chat open
- **WHEN** the person has that chat open
- **THEN** no push shows for its messages

#### Scenario: Reading the chat
- **WHEN** the person opens the chat
- **THEN** its push leaves the phone's notifications

#### Scenario: Own messages
- **WHEN** the person writes in a chat
- **THEN** they get no push for their own message

### Requirement: Opening a notification
Tapping a push or a notification in the list SHALL open the place where the person can act on it.

#### Scenario: Requests
- **WHEN** the person taps a notification about new requests or about someone who isn't coming
- **THEN** the meetup's requests screen opens

#### Scenario: Chat
- **WHEN** the person taps an invitation, a reminder or a chat message
- **THEN** the meetup's chat opens

#### Scenario: Cancelled
- **WHEN** the person taps a cancellation
- **THEN** the meetup's chat opens if they are in it, and otherwise "Meetups" opens on "My requests"

#### Scenario: Not this time
- **WHEN** the person taps "Not this time"
- **THEN** "Meetups" opens on "My requests"

#### Scenario: Meetup gone
- **WHEN** the person taps a push whose meetup has been deleted
- **THEN** the screen it opens says "Meetup not found."

### Requirement: Asking to allow notifications
On Android the app SHALL ask once per device whether to send notifications, after the person first sends a request or publishes a meetup, with its own sheet before the system's dialog.

#### Scenario: After the first request
- **WHEN** the person sends their first request and the phone has not been asked yet
- **THEN** a sheet over the feed shows an example push "You're invited! 🥳", "Want to stay in the loop?", "Turn on notifications" and "Not now"

#### Scenario: After the first meetup
- **WHEN** the person publishes their first meetup and the phone has not been asked yet
- **THEN** the same sheet opens over "Meetups" with the example push "3 new requests 🙌"

#### Scenario: Turning on
- **WHEN** the person taps "Turn on notifications"
- **THEN** Android's own dialog asks, and after "Allow" pushes start coming

#### Scenario: Not now
- **WHEN** the person taps "Not now"
- **THEN** the sheet closes and the app never asks on this device again

#### Scenario: Don't allow
- **WHEN** the person taps "Don't allow" in Android's dialog
- **THEN** the app never asks again, and pushes can be turned on only in the phone's settings

#### Scenario: Already allowed
- **WHEN** the phone already allows the app's notifications, as Android 12 and older do
- **THEN** no sheet opens and pushes come

#### Scenario: The web
- **WHEN** the person uses the web app
- **THEN** it never asks

### Requirement: Notification settings
"Notifications" in settings SHALL open a dialog with the switches "Requests to my meetups", "Answers to my requests", "Chat messages", "Meetup reminders" and "Cancelled meetups", each saved as soon as it is switched, and "Done".

#### Scenario: Default
- **WHEN** the person has not changed anything
- **THEN** every switch is on

#### Scenario: Switching a kind off
- **WHEN** the person switches a kind off
- **THEN** from then on it sends neither pushes nor list items: "Requests to my meetups" covers new requests and people who aren't coming, "Answers to my requests" covers invitations and "Not this time"

#### Scenario: Row in settings
- **WHEN** settings open
- **THEN** "Notifications" says "On" while any switch is on and "Off" when all are off

#### Scenario: Saving fails
- **WHEN** a switch cannot be saved
- **THEN** it goes back and the dialog says "No connection. Check your internet and try again." or "Something went wrong. Please try again."

#### Scenario: Phone does not allow notifications
- **WHEN** Android does not allow the app's notifications
- **THEN** the switches still decide what the list gets, and pushes come only once the phone allows them

### Requirement: Pushes follow the signed-in account
A device SHALL get pushes only for the account signed in on it.

#### Scenario: Signing out
- **WHEN** the person signs out
- **THEN** the device gets no more pushes for that account

#### Scenario: Another account
- **WHEN** someone else signs in on the same device
- **THEN** the device gets pushes for that account only

#### Scenario: Deleted account
- **WHEN** the person deletes their account
- **THEN** no device gets pushes for it anymore

### Requirement: Push language
Pushes SHALL come in the recipient's app language, in English where a text is not translated yet, with times as in the meetup's city.

#### Scenario: Language changed
- **WHEN** the person changes the app language
- **THEN** the next pushes come in that language
