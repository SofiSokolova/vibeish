# blocking Specification

## Purpose

Lets a person keep away from someone without leaving the app and without that person noticing: a block keeps the two people's meetups out of each other's feeds, cancels requests between them for upcoming meetups and collapses the blocked person's messages in shared chats, while meetups they already shared stay.

## Requirements

### Requirement: Block a person
A person SHALL be able to block someone from that person's profile or from a report's confirmation, after a confirmation that says what blocking does.

#### Scenario: Confirmation
- **WHEN** the person taps "Block" on someone's profile, or "Block organizer", "Block author" or "Block" after a report
- **THEN** a confirmation titled "Block this person?" shows that person's name, the lines "You won't see each other's meetups in the feed anymore.", "Their messages in chats you share will be collapsed.", "Requests between you for upcoming meetups will be cancelled." and "{{name}} won't be notified. You can unblock them in settings.", and the buttons "Block" and "Cancel"

#### Scenario: No requests between them
- **WHEN** neither person has a request to join the other's upcoming meetups
- **THEN** the confirmation leaves out the line about requests

#### Scenario: Confirming
- **WHEN** the person taps "Block"
- **THEN** the block takes effect and the person stays where they were: on the profile "Block" turns into "Unblock", and in a chat that person's messages collapse

#### Scenario: Organizer of an upcoming meetup
- **WHEN** the person blocks the organizer of an upcoming meetup from that meetup's screen, through its report confirmation or through the organizer's profile
- **THEN** the app leaves the meetup's screen for the feed, right away after a report or when the person goes back from the profile

#### Scenario: Cancel
- **WHEN** the person taps "Cancel"
- **THEN** the confirmation closes and nothing changes

### Requirement: Each other's meetups leave the feed
While either of two people has blocked the other, the app SHALL keep each one's meetups out of the other's feed and map and not let either ask to join the other's meetups.

#### Scenario: Feed and map
- **WHEN** either person has blocked the other
- **THEN** neither sees the other's meetups in the feed or on the map

#### Scenario: A meetup they never asked to join
- **WHEN** one of them opens a meetup the other organizes and never asked to join it, for example from a link
- **THEN** the screen says "Meetup not found."

### Requirement: Meetups the two already shared
A block SHALL keep a meetup that one of the two organizes open to the other if the other had asked to join it, with its chat for whoever is still in the group.

#### Scenario: Past meetup together
- **WHEN** the meetup is over and the other person was invited to it
- **THEN** both still find it under "Past" on the Meetups screen and can open it and its chat, with each other's names and photos as before

#### Scenario: Request the block declined
- **WHEN** the block declined the other person's request to an upcoming meetup
- **THEN** they can still open that meetup from the Meetups screen, without its chat

### Requirement: Requests cancelled by a block
Blocking someone SHALL cancel the requests between the two people for upcoming meetups and leave requests for past meetups as they are.

#### Scenario: The person's own requests
- **WHEN** the person blocks someone whose upcoming meetup they asked to join or were invited to
- **THEN** their request is withdrawn as if they had withdrawn it themselves: a spot it took frees up and they leave that meetup's chat

#### Scenario: Requests to the person's meetups
- **WHEN** the person blocks someone who asked to join or was invited to one of the person's upcoming meetups
- **THEN** that request is declined, a spot it took frees up and the blocked person leaves that meetup's chat, and to them it looks like any declined request

#### Scenario: Past meetups
- **WHEN** the meetup is already over
- **THEN** the request stays as it is

#### Scenario: Unblocking later
- **WHEN** the person later unblocks them
- **THEN** the cancelled requests stay cancelled

### Requirement: Collapsed messages in shared chats
In a meetup chat both people are in, the app SHALL collapse the blocked person's messages for the person who blocked them.

#### Scenario: Collapsed message
- **WHEN** a message from the blocked person is in the chat, including one that arrives while the chat is open
- **THEN** the person who blocked them sees in its place a placeholder with the message's time, the line "Message from a blocked user" and "Show", without the name or the text

#### Scenario: Show and Hide
- **WHEN** the person taps "Show"
- **THEN** the text appears in the placeholder with "Hide", which collapses it again, and the message is collapsed again the next time the chat opens

#### Scenario: Unread badges
- **WHEN** the blocked person writes in a shared chat
- **THEN** the message does not count toward the unread badges of the person who blocked them

#### Scenario: Both blocked each other
- **WHEN** both people have blocked each other
- **THEN** each sees the other's messages collapsed

#### Scenario: After unblocking
- **WHEN** the person unblocks them
- **THEN** their messages show as usual again

### Requirement: No sign of the block for the blocked person
The app SHALL keep shared meetups, shared chats and the blocker's profile looking to the blocked person as they did before the block, without notifying them.

#### Scenario: No notification
- **WHEN** someone is blocked
- **THEN** nothing in the app notifies them

#### Scenario: The blocker's profile
- **WHEN** the blocked person taps the blocker's name in a meetup or chat they share
- **THEN** the blocker's profile opens as before, with "Report" and "Block"

#### Scenario: Shared chat
- **WHEN** the blocked person reads a chat they share with the blocker
- **THEN** they see the blocker's name and messages as before, and their own messages show as read once the blocker has opened the chat

### Requirement: Warning before joining a group with a blocked person
Before a person asks to join a meetup whose group already has someone they blocked, the app SHALL warn them and let them continue or cancel.

#### Scenario: Warning
- **WHEN** the person swipes a meetup's card right or taps "VIBE" in the feed or on the meetup's screen, and someone the organizer invited is a person they blocked
- **THEN** a warning "Someone you blocked is in this group" says "If you're invited, their messages in the chat will be collapsed, but they will see yours." and offers "Continue" and "Cancel"

#### Scenario: Continue
- **WHEN** the person taps "Continue"
- **THEN** the note to the organizer opens as it does without a warning

#### Scenario: Cancel
- **WHEN** the person taps "Cancel"
- **THEN** no request is sent and the meetup stays where it was

#### Scenario: Nobody blocked in the group
- **WHEN** nobody the person blocked is in the group, even if someone in it blocked the person
- **THEN** the note to the organizer opens right away, without a warning

### Requirement: Blocked list in settings
Settings SHALL list the people the person blocked, each with a button to unblock them.

#### Scenario: The list
- **WHEN** the person taps "Blocked users" in the Safety section of Settings
- **THEN** a dialog "Blocked users" lists each blocked person with their photo, or the first letter of the name when there is none, their name and an "Unblock" button, with the line "You don't see each other's meetups in the feed, and their messages in chats you share are collapsed." and "Done"

#### Scenario: Nobody blocked
- **WHEN** the person has blocked nobody
- **THEN** the dialog says "Nothing here: you haven't blocked anyone."

#### Scenario: Deleted account
- **WHEN** a blocked person deletes their account
- **THEN** they are no longer in the list

### Requirement: Unblock a person
Unblocking SHALL take effect only after the person confirms it, without notifying the unblocked person.

#### Scenario: Confirmation
- **WHEN** the person taps "Unblock" next to someone in the Blocked users list or on that person's profile
- **THEN** a confirmation titled "Unblock this person?" shows that person's name with "Unblock" and "Cancel"

#### Scenario: Confirming
- **WHEN** the person taps "Unblock" in the confirmation
- **THEN** the two see each other's meetups in the feed again and that person's messages are no longer collapsed, and the person leaves the list or, on their profile, "Unblock" turns back into "Block"

#### Scenario: Cancel
- **WHEN** the person taps "Cancel" in the confirmation
- **THEN** the confirmation closes and nothing changes

#### Scenario: Not notified
- **WHEN** someone is unblocked
- **THEN** nothing in the app notifies them
