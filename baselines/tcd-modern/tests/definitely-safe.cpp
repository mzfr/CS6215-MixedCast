struct Animal { virtual ~Animal() = default; };
struct Cat : Animal { int cat = 1; };

int main() {
  Animal *animal = new Cat;
  Cat *cat = static_cast<Cat *>(animal);
  int result = cat->cat;
  delete animal;
  return result;
}
