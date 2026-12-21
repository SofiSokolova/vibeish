# Spec Delta

## MODIFIED Requirements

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
